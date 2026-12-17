package beacondot

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"time"

	"github.com/oneworkspacestudio/one-workspace/pkg/apphost"
)

const Version = "1.7.0"

type Engine struct {
	host       *apphost.Host
	token      string
	runtimeDir string
	endpoint   atomic.Pointer[url.URL]
}

func Register(h *apphost.Host) (apphost.Application, error) {
	if h.Config.Issuer == "" || h.Config.Owner == "" {
		return nil, errors.New("Beacon Dot requires the Workspace MyAccounts client")
	}
	exe, err := os.Executable()
	if err != nil {
		return nil, err
	}
	e := &Engine{host: h, token: apphost.ID(), runtimeDir: filepath.Join(filepath.Dir(exe), "BeaconDot")}
	for _, file := range []string{"node.exe", filepath.Join("server", "server.mjs"), filepath.Join("web", "index.html")} {
		if info, err := os.Stat(filepath.Join(e.runtimeDir, file)); err != nil || !info.Mode().IsRegular() {
			return nil, errors.New("Beacon Dot runtime files are missing. Repair this app through Workspace Updates.")
		}
	}
	e.bind()
	return e, nil
}

func (e *Engine) bind() {
	h := e.host
	h.UIHandler = h.Require(e.forward)
	h.Mux.HandleFunc("GET /api/", h.Require(e.forward))
	h.Mux.HandleFunc("POST /api/", h.Require(e.forward))
	h.Mux.HandleFunc("GET /api/admin/providers", h.Owner(e.forward))
	h.Mux.HandleFunc("POST /api/admin/providers", h.Owner(e.forward))
	h.HealthCheck = func() error {
		if e.endpoint.Load() == nil {
			return errors.New("Beacon Dot engine is starting")
		}
		return nil
	}
}

func (e *Engine) forward(w http.ResponseWriter, r *http.Request) {
	destination := e.endpoint.Load()
	if destination == nil {
		apphost.Problem(w, http.StatusServiceUnavailable, "Beacon Dot is starting. Try again shortly.")
		return
	}
	user := apphost.Current(r).User
	public, _ := url.Parse(e.host.Config.Origin)
	proxy := &httputil.ReverseProxy{
		Rewrite: func(p *httputil.ProxyRequest) {
			p.SetURL(destination)
			p.Out.Host = public.Host
			for _, name := range []string{"Cookie", "Authorization", "X-CSRF-Token", "X-Workspace-Expected-Account", "Upgrade"} {
				p.Out.Header.Del(name)
			}
			p.Out.Header.Set("X-Beacon-Bridge", e.token)
			p.Out.Header.Set("X-Beacon-Account", user.ID)
			p.Out.Header.Set("X-Beacon-Role", user.Role)
		},
		ModifyResponse: func(response *http.Response) error {
			response.Header.Del("Set-Cookie")
			response.Header.Set("Cache-Control", "no-store")
			return nil
		},
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, err error) {
			apphost.Problem(w, http.StatusServiceUnavailable, "Beacon Dot is restarting. Try again shortly.")
		},
	}
	proxy.ServeHTTP(w, r)
}

func (e *Engine) Run(ctx context.Context) error {
	script := filepath.Join(e.runtimeDir, "server", "server.mjs")
	cmd := exec.CommandContext(ctx, filepath.Join(e.runtimeDir, "node.exe"), script)
	cmd.Dir = e.host.Config.Data
	cmd.Env = []string{
		"BEACON_DATA=" + filepath.Join(e.host.Config.Data, "engine"),
		"BEACON_PORT=0",
		"BEACON_WORKSPACE_ORIGIN=" + e.host.Config.Origin,
		"BEACON_WORKSPACE_BRIDGE=" + e.token,
	}
	for _, name := range []string{"SystemRoot", "SystemDrive", "TEMP", "TMP"} {
		if value, present := os.LookupEnv(name); present {
			cmd.Env = append(cmd.Env, name+"="+value)
		}
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	lifetime, err := cmd.StdinPipe()
	if err != nil {
		stdout.Close()
		return err
	}
	defer lifetime.Close()
	cmd.Stderr = io.Discard
	if err = cmd.Start(); err != nil {
		stdout.Close()
		return err
	}
	done := make(chan error, 1)
	started := make(chan string, 1)
	go func() {
		read := bufio.NewScanner(stdout)
		if read.Scan() {
			started <- read.Text()
		} else {
			started <- ""
		}
		for read.Scan() {
		}
		done <- cmd.Wait()
	}()
	deadline := time.NewTimer(20 * time.Second)
	defer deadline.Stop()
	fail := func(err error) error {
		_ = cmd.Process.Kill()
		<-done
		return err
	}
	select {
	case line := <-started:
		port, err := strconv.Atoi(strings.TrimPrefix(line, "BEACON_PORT "))
		if err != nil || port < 1 || port > 65535 || !strings.HasPrefix(line, "BEACON_PORT ") {
			return fail(errors.New("Beacon Dot engine did not start. Check the installed runtime files."))
		}
		e.endpoint.Store(&url.URL{Scheme: "http", Host: fmt.Sprintf("127.0.0.1:%d", port)})
	case <-deadline.C:
		return fail(errors.New("Beacon Dot engine startup timed out"))
	case <-ctx.Done():
		return fail(nil)
	}
	defer e.endpoint.Store(nil)
	err = <-done
	if ctx.Err() == nil {
		return fmt.Errorf("Beacon Dot engine stopped: %v", err)
	}
	return nil
}
