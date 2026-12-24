package pipkinvoice

import (
	"bufio"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"time"

	"github.com/oneworkspacestudio/one-workspace/pkg/apphost"
)

const Version = "1.1.0"

type studio struct {
	host                           *apphost.Host
	archive, data, engines, bridge string
	proxy                          atomic.Pointer[httputil.ReverseProxy]
}

func Register(host *apphost.Host) (apphost.Application, error) {
	if host.Config.Issuer == "" || host.Config.Owner == "" || host.Base != "/pipkin" {
		return nil, errors.New("Pipkin Voice Studio requires its One Workspace owner sign-in")
	}
	executable, err := os.Executable()
	if err != nil {
		return nil, err
	}
	app := &studio{
		host:    host,
		archive: filepath.Join(filepath.Dir(executable), "PipkinVoiceStudio", "runtime.zip"),
		data:    filepath.Join(host.Config.Data, "studio"),
		engines: filepath.Join(filepath.Dir(host.Config.Data), "runtime", "pipkin", "engines"),
		bridge:  apphost.ID(),
	}
	if err := apphost.PrepareData(app.engines, "pipkin-engines"); err != nil {
		return nil, err
	}
	host.UIHandler = host.Owner(app.forward)
	for _, method := range []string{"GET", "POST", "PUT", "DELETE"} {
		host.Mux.HandleFunc(method+" /api/", host.Owner(app.forward))
	}
	host.BackupPaths = append(host.BackupPaths, "studio/voices", "studio/jobs")
	host.SnapshotFiles = map[string]func(string) error{"studio/studio.sqlite": app.snapshot}
	host.HealthCheck = func() error {
		if app.proxy.Load() == nil {
			return errors.New("Pipkin Voice Studio is starting")
		}
		return nil
	}
	return app, nil
}

func (app *studio) snapshot(destination string) error {
	database := filepath.Join(app.data, "studio.sqlite")
	if _, err := os.Stat(database); err != nil {
		return err
	}
	connection, err := sql.Open("sqlite", database)
	if err != nil {
		return err
	}
	defer connection.Close()
	_, err = connection.Exec("VACUUM INTO ?", destination)
	return err
}

func (app *studio) forward(w http.ResponseWriter, r *http.Request) {
	proxy := app.proxy.Load()
	if proxy == nil {
		apphost.Problem(w, http.StatusServiceUnavailable, "Voice Studio is starting. Try again shortly.")
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		r.Body = http.MaxBytesReader(w, r.Body, 2<<30)
	}
	proxy.ServeHTTP(w, r)
}

func (app *studio) reverseProxy(destination *url.URL) *httputil.ReverseProxy {
	return &httputil.ReverseProxy{
		FlushInterval: -1,
		Rewrite: func(request *httputil.ProxyRequest) {
			request.SetURL(destination)
			request.Out.Host = destination.Host
			for _, name := range []string{"Authorization", "Cookie", "Origin", "Upgrade", "X-CSRF-Token", "X-Workspace-Expected-Account"} {
				request.Out.Header.Del(name)
			}
			request.Out.Header.Set("X-Pipkin-Bridge", app.bridge)
		},
		ModifyResponse: func(response *http.Response) error {
			response.Header.Del("Set-Cookie")
			response.Header.Set("Cache-Control", "no-store")
			return nil
		},
		ErrorHandler: func(w http.ResponseWriter, _ *http.Request, _ error) {
			apphost.Problem(w, http.StatusServiceUnavailable, "Voice Studio is restarting. Try again shortly.")
		},
	}
}

func (app *studio) Run(parent context.Context) error {
	runtime, err := prepareRuntime(app.archive, app.engines)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(app.data, 0700); err != nil {
		return err
	}
	ctx, stop := context.WithCancel(parent)
	defer stop()
	working := filepath.Join(runtime, "studio")
	log, err := os.OpenFile(filepath.Join(app.host.Config.Data, "engine.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	defer log.Close()
	reader, writer := io.Pipe()
	defer reader.Close()
	environment := []string{
		"PIPKIN_VOICE_HOME=" + app.data,
		"PIPKIN_VOICE_MODEL_HOME=" + app.engines,
		"PIPKIN_WORKSPACE_BRIDGE=" + app.bridge,
		"PYTHONUTF8=1",
		"PYTHONDONTWRITEBYTECODE=1",
		"UV_PYTHON_INSTALL_DIR=" + filepath.Join(app.engines, "python"),
		"TEMP=" + app.data, "TMP=" + app.data,
		"PATH=" + strings.Join([]string{
			filepath.Join(runtime, "tools", "ffmpeg", "bin"), os.Getenv("PATH"),
		}, ";"),
	}
	for _, name := range []string{"USERPROFILE", "LOCALAPPDATA", "APPDATA", "ProgramFiles", "ProgramData", "COMSPEC", "PATHEXT", "NUMBER_OF_PROCESSORS"} {
		if value, ok := os.LookupEnv(name); ok {
			environment = append(environment, name+"="+value)
		}
	}
	done := make(chan error, 1)
	go func() {
		err := apphost.Service(ctx, filepath.Join(runtime, "python", "python.exe"), working,
			[]string{"-u", "-m", "voice_studio.workspace"}, environment, io.MultiWriter(log, writer))
		writer.Close()
		done <- err
	}()
	started := make(chan int, 1)
	go func() {
		scanner := bufio.NewScanner(reader)
		for scanner.Scan() {
			line := scanner.Text()
			if value, ok := strings.CutPrefix(line, "PIPKIN_PORT "); ok {
				if port, err := strconv.Atoi(value); err == nil && port > 0 && port <= 65535 {
					select {
					case started <- port:
					default:
					}
				}
			}
		}
	}()
	fail := func(err error) error {
		stop()
		<-done
		return err
	}
	select {
	case err := <-done:
		return fmt.Errorf("Pipkin worker stopped during startup: %v", err)
	case <-parent.Done():
		return fail(nil)
	case <-time.After(45 * time.Second):
		return fail(errors.New("Pipkin worker startup timed out"))
	case port := <-started:
		destination := &url.URL{Scheme: "http", Host: fmt.Sprintf("127.0.0.1:%d", port)}
		if err := app.awaitWorker(ctx, destination); err != nil {
			return fail(err)
		}
		app.proxy.Store(app.reverseProxy(destination))
	}
	defer app.proxy.Store(nil)
	if err := <-done; parent.Err() == nil {
		return fmt.Errorf("Pipkin worker exited: %v", err)
	}
	return nil
}

func (app *studio) awaitWorker(ctx context.Context, endpoint *url.URL) error {
	timeout, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()
	client := &http.Client{Timeout: 2 * time.Second}
	ticker := time.NewTicker(250 * time.Millisecond)
	defer ticker.Stop()
	for {
		request, err := http.NewRequestWithContext(timeout, http.MethodGet, endpoint.String()+"/", nil)
		if err != nil {
			return err
		}
		request.Header.Set("X-Pipkin-Bridge", app.bridge)
		if response, err := client.Do(request); err == nil {
			response.Body.Close()
			if response.StatusCode == http.StatusOK {
				return nil
			}
		}
		select {
		case <-timeout.Done():
			return errors.New("Pipkin worker did not serve the installed frontend")
		case <-ticker.C:
		}
	}
}
