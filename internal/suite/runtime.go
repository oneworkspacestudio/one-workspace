package suite

import (
	"context"
	"errors"
	"fmt"
	"github.com/oneworkspacestudio/one-workspace/internal/catalog"
	"github.com/oneworkspacestudio/one-workspace/internal/platform"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

type Runtime struct {
	myaiProjectsMu     sync.Mutex
	socialGuardMu      sync.Mutex
	socialGuardToken   string
	socialGuardTokenAt time.Time
	sharedOnce         sync.Once
	sharedErr          error
	Config             Config
	Secrets            Secrets
	mu                 sync.RWMutex
	status             map[string]string
	job                *platform.Job
	tunnelJob          *platform.Job
	appCancel          context.CancelFunc
	appContext         context.Context
	active             map[string]bool
	supervisors        sync.WaitGroup
	children           sync.WaitGroup
	appTasks           sync.WaitGroup
	operations         sync.Mutex
	rootContext        context.Context
	backups            *backupController
	cancel             context.CancelFunc
	progress           *ProgressTracker
	tunnelExit         chan error
	mailProvisionToken string
	chatDirectoryToken string
}

func (rt *Runtime) set(id, state string) { rt.mu.Lock(); rt.status[id] = state; rt.mu.Unlock() }
func (rt *Runtime) Status() map[string]string {
	rt.mu.RLock()
	defer rt.mu.RUnlock()
	out := map[string]string{}
	for k, v := range rt.status {
		out[k] = v
	}
	return out
}
func Run(ctx context.Context, c Config, s Secrets) (runErr error) {
	if e := validateProgramDataSeparation(c); e != nil {
		return e
	}
	if e := CheckUpdateRecovery(c); e != nil {
		return e
	}
	if e := validateManagedStorageSettings(c, false); e != nil {
		return e
	}
	lock, e := platform.Lock(filepath.Join(c.Data, "runtime.lock"))
	if e != nil {
		return e
	}
	defer lock.Close()
	progress := NewProgress("starting", StartupSteps(c), filepath.Join(c.Data, "startup-progress.json"))
	progress.Step("checks", "running", "Checking the selected installation")
	defer func() {
		if runErr != nil {
			progress.Finish("failed", "Workspace could not start", runErr)
		} else {
			progress.Finish("stopped", "Workspace has stopped", nil)
		}
	}()
	if e = CheckPorts(c); e != nil {
		return e
	}
	appCount := len(c.Catalog.Apps)
	c, s, e = startupDefaults(ctx, c, s, func(detail string) { progress.Step("checks", "running", detail) })
	if e != nil {
		return e
	}
	// A legacy update can add steps before app startup begins.
	if len(c.Catalog.Apps) != appCount {
		progress = NewProgress("starting", StartupSteps(c), filepath.Join(c.Data, "startup-progress.json"))
	}
	restoreTemp, tempErr := setWorkspaceTemp(c)
	if tempErr != nil {
		return tempErr
	}
	defer restoreTemp()
	progress.Step("checks", "done", "Storage and ports are available")
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	job, e := platform.NewJob()
	if e != nil {
		return e
	}

	rt := &Runtime{Config: c, Secrets: s, status: map[string]string{}, job: job, cancel: cancel, progress: progress, tunnelExit: make(chan error, 1)}
	rt.rootContext = ctx
	rt.backups = newBackupController(c)
	defer func() {
		cancel()
		rt.operations.Lock()
		defer rt.operations.Unlock()
		rt.stopApps()
		rt.tunnelJob.Close()
	}()
	rt.mailProvisionToken = platform.Token()
	rt.chatDirectoryToken = platform.Token()
	token := platform.Token()
	if e = platform.SaveSecret(filepath.Join(c.Data, "control.dpapi"), map[string]string{"token": token}); e != nil {
		return e
	}
	var ready atomic.Pointer[http.Handler]
	server, errc, e := workspaceOrigin(c.Port, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if handler := ready.Load(); handler != nil {
			(*handler).ServeHTTP(w, r)
			return
		}
		workspaceUnavailable(w, "Workspace is starting. Try again shortly.")
	}))
	if e != nil {
		return e
	}
	defer server.Close()
	if c.Tunnel {
		rt.tunnelJob, e = platform.NewJob()
		if e != nil {
			return e
		}
		progress.Step("tunnel", "running", "Starting your dedicated Cloudflare connector")
		if e = rt.startTunnel(ctx); e != nil {
			return e
		}
		progress.Step("tunnel", "done", "Connector process started; domain reachability is checked next")
	}
	if e = rt.startApps(ctx, true); e != nil {
		return e
	}
	progress.Step("portal", "running", "Connecting the Workspace portal to MyAccounts")
	portal, e := NewPortal(ctx, rt)
	if e != nil {
		return e
	}
	handler := portal.Handler(token)
	ready.Store(&handler)
	progress.Step("portal", "done", "Workspace is listening and ready to open")
	rt.finishStartup()
	_ = platform.SaveJSON(filepath.Join(c.Data, "running.json"), map[string]any{"pid": os.Getpid(), "origin": c.Origin, "started": time.Now().UTC()})
	go rt.backupSchedule(ctx)
	go startupUpdateCleanup(ctx, c)
	select {
	case <-ctx.Done():
	case e = <-errc:
		if !errors.Is(e, http.ErrServerClosed) {
			return e
		}
	}
	stop, cancelStop := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancelStop()
	_ = server.Shutdown(stop)
	return nil
}
func appLoopbackAddress(app catalog.App, host string) string {
	if app.ID == "froststock" {
		// My Hosting's Caddy binds to IPv4, independently of the catalog.
		// Keep Froststock's saved port while isolating its private listener.
		host = "::1"
	}
	return net.JoinHostPort(host, strconv.Itoa(app.Port))
}

func (rt *Runtime) command(app catalog.App) *exec.Cmd {
	c, s := rt.Config, rt.Secrets
	vars := strings.NewReplacer("${DATA}", c.Data, "${FILES}", c.Files, "${ORIGIN}", c.Origin, "${ISSUER}", c.Issuer, "${PORT}", strconv.Itoa(app.Port), "${ROUTE}", app.Route)
	args := []string{}
	for _, v := range app.Args {
		if app.ID == "froststock" && v == "127.0.0.1:${PORT}" {
			args = append(args, appLoopbackAddress(app, "127.0.0.1"))
			continue
		}
		args = append(args, vars.Replace(v))
	}
	if app.ID == "chat" {
		for index := 0; index+1 < len(args); index++ {
			if args[index] == "--origin" {
				args[index+1] = chatOrigin(c)
			}
		}
	}
	cmd := exec.Command(filepath.Join(c.Programs, filepath.FromSlash(app.Executable)), args...)
	cmd.Dir = appWorkingDir(c, app.ID)
	cmd.Env = append(os.Environ(), "TEMP="+runtimeTemp(c, app.ID), "TMP="+runtimeTemp(c, app.ID), "WORKSPACE_APP_DATA_DIR="+appWorkingDir(c, app.ID))
	for k, v := range app.Env {
		cmd.Env = append(cmd.Env, k+"="+vars.Replace(v))
	}
	if app.ID == "drive" {
		cmd.Env = append(cmd.Env, "FILEBROWSER_ADMIN_PASSWORD="+s.RecoveryPassword, "FILEBROWSER_OIDC_CLIENT_SECRET="+s.Clients["drive"].Secret)
	} else if app.OIDC {
		client := s.Clients[app.ID]
		cmd.Env = append(cmd.Env, "WORKSPACE_OIDC_ISSUER="+c.Issuer, "WORKSPACE_OIDC_CLIENT_ID="+client.ID, "WORKSPACE_OIDC_CLIENT_SECRET="+client.Secret, "WORKSPACE_OIDC_REDIRECT_URI="+c.Origin+app.Callback)
		if app.ID == "music" {
			cmd.Env = append(cmd.Env, "WORKSPACE_MUSIC_DIR="+filepath.Join(c.Files, "Music"), "WORKSPACE_BASE_PATH="+strings.TrimRight(app.Route, "/"), "WORKSPACE_OWNER_SUBJECT="+c.Owner)
			cmd.Env = append(cmd.Env, "TEMP="+musicRuntimeTemp(c), "TMP="+musicRuntimeTemp(c))
		}
		if app.ID == "shield" {
			cmd.Env = append(cmd.Env, "MYSHIELD_LAB=0")
		}
		if app.ID == "forms" {
			cmd.Env = append(cmd.Env, fmt.Sprintf("MYFORMS_DRIVE_URL=http://127.0.0.1:%d/_integration/forms/drive", c.Port), "MYFORMS_DRIVE_TOKEN="+formsCapability(client.Secret))
		}
		if app.ID == "finance" {
			cmd.Env = append(cmd.Env, "MYFINANCE_BACKUP_DIR="+filepath.Join(c.Files, "One Workspace Backups", "My Finance"))
		}
		if app.ID == "froststock" {
			cmd.Env = append(cmd.Env, "FROSTSTOCK_DRIVE_ROOT="+filepath.Join(c.Files, "Froststock"))
		}
		if foundationApp(app.ID) {
			cmd.Env = append(cmd.Env, "WORKSPACE_OWNER_SUBJECT="+c.Owner, "WORKSPACE_HOME_URL="+c.Origin)
			if app.ID == "push" {
				cmd.Env = append(cmd.Env, pushEnvironment(c, s)...)
			}
			if app.ID == "monitor" {
				cmd.Env = append(cmd.Env, fmt.Sprintf("WORKSPACE_REGISTRY_URL=http://127.0.0.1:%d/_integration/monitor", c.Port), "WORKSPACE_REGISTRY_TOKEN="+monitorCapability(client.Secret))
			}
		}
		if app.ID == "clips" {
			cmd.Env = append(cmd.Env, "MYCLIPS_PHOTOS_ROOT="+clipsRoot(c), fmt.Sprintf("MYCLIPS_STORAGE_GUARD_URL=http://127.0.0.1:%d/_integration/clips/storage", c.Port), "MYCLIPS_STORAGE_GUARD_TOKEN="+clipsCapability(client.Secret))
		}
		if app.ID == "aiservice" {
			if myai, ok := s.Clients["myai"]; ok {
				cmd.Env = append(cmd.Env, "AISERVICE_MYAI_TOKEN="+myaiCapability("ai-service:"+myai.Secret))
			}
		}
		if app.ID == "wardrobe" {
			cmd.Env = append(cmd.Env, "MYWARDROBE_DRIVE_ROOT="+wardrobeRoot(c),
				fmt.Sprintf("MYWARDROBE_DRIVE_GUARD_URL=http://127.0.0.1:%d/_integration/wardrobe/storage", c.Port),
				"MYWARDROBE_DRIVE_GUARD_TOKEN="+wardrobePhotos.capability(client.Secret))
		}
		if app.ID == "fieldnotes" {
			if search, ok := c.Catalog.Find("websearch"); ok {
				cmd.Env = append(cmd.Env, fmt.Sprintf("FIELDNOTES_BROWSER_URL=http://127.0.0.1:%d", search.Port))
			}
		}
		if app.ID == "pet" {
			service, _ := c.Catalog.Find("aiservice")
			cmd.Env = append(cmd.Env, "PET_AI_SERVICE_PORT="+strconv.Itoa(service.Port))
		}
		if app.ID == "myai" {
			if service, ok := c.Catalog.Find("aiservice"); ok {
				cmd.Env = append(cmd.Env, fmt.Sprintf("MYAI_SERVICE_URL=http://127.0.0.1:%d", service.Port), "MYAI_SERVICE_TOKEN="+myaiCapability("ai-service:"+client.Secret))
			}
			cmd.Env = append(cmd.Env, "MYAI_DRIVE_ROOT="+myaiRoot(c), fmt.Sprintf("MYAI_STORAGE_GUARD_URL=http://127.0.0.1:%d/_integration/myai/storage", c.Port), "MYAI_STORAGE_GUARD_TOKEN="+myaiCapability(client.Secret), "MYAI_PROJECTS_ROOT="+myaiProjectsRoot(c), fmt.Sprintf("MYAI_PROJECTS_URL=http://127.0.0.1:%d/_integration/myai/projects", c.Port), fmt.Sprintf("MYAI_WORKSPACE_URL=http://127.0.0.1:%d/_integration/myai/workspace", c.Port))
		}
		if app.ID == "social" {
			cmd.Env = append(cmd.Env, "MYSOCIAL_NATIVE_UPLOADS=2", "MYSOCIAL_PHOTOS_ROOT="+socialRoot(c), fmt.Sprintf("MYSOCIAL_STORAGE_GUARD_URL=http://127.0.0.1:%d/_integration/social/storage", c.Port), "MYSOCIAL_STORAGE_GUARD_TOKEN="+socialCapability(client.Secret))
		}
		if app.ID == "hosting" {
			cmd.Env = append(cmd.Env, "WORKSPACE_OWNER_SUBJECT="+c.Owner)
			if _, installed := c.Catalog.Find("gitea"); installed {
				cmd.Env = append(cmd.Env, "WORKSPACE_GIT_URL="+strings.TrimRight(c.Origin, "/")+"/git", fmt.Sprintf("MYHOSTING_GIT_BRIDGE_URL=http://127.0.0.1:%d/_integration/hosting/git", c.Port), "MYHOSTING_GIT_BRIDGE_TOKEN="+hostingGitCapability(client.Secret))
			}
			if c.HostingDomain != "" {
				cmd.Env = append(cmd.Env, hostingSiteEnvironment(c, s)...)
			}
		}
		if app.ID == "chat" {
			cmd.Env = append(cmd.Env, pushEnvironment(c, s)...)
			cmd.Env = append(cmd.Env, "WORKSPACE_CHAT_DIRECTORY_TOKEN="+rt.chatDirectoryToken)
			cmd.Env = append(cmd.Env, "WORKSPACE_HOME_URL="+c.Origin, fmt.Sprintf("WORKSPACE_CHAT_CATALOG_URL=http://127.0.0.1:%d/_integration/chat/catalog", c.Port))
			cmd.Env = append(cmd.Env, "WORKSPACE_OIDC_REDIRECT_URI="+chatOrigin(c)+"/auth/callback")
			cmd.Env = append(cmd.Env, "WORKSPACE_CHAT_MANAGER_CAPABILITIES=isolated-chat-origin-v1")
		}
		if app.ID == "mail" {
			cmd.Env = append(cmd.Env, "WORKSPACE_BASE_PATH="+strings.TrimRight(app.Route, "/"), "WORKSPACE_OWNER_SUBJECT="+c.Owner)
			cmd.Env = append(cmd.Env, "WORKSPACE_MAIL_PROVISION_TOKEN="+rt.mailProvisionToken)
			if c.HostingDomain != "" && !usesShared(c, "mail") {
				cmd.Env = append(cmd.Env, "WORKSPACE_MAIL_DOMAIN="+c.HostingDomain, "WORKSPACE_MAIL_DNS_ZONE="+c.DNSZoneID, "WORKSPACE_MAIL_DNS_TOKEN="+s.MailDNSToken)
			}
		}
	}
	if usesShared(c, app.ID) {
		cmd.Env = append(cmd.Env, "WORKSPACE_SHARED_DATA="+filepath.Join(c.Data, "shared"))
	}
	log := &platform.Log{Path: filepath.Join(c.Data, "logs", app.ID+".log")}
	cmd.Stdout = log
	cmd.Stderr = log
	return cmd
}
func (rt *Runtime) start(ctx context.Context, app catalog.App) (startErr error) {
	rt.mu.Lock()
	if rt.active == nil {
		rt.active = map[string]bool{}
	}
	if rt.active[app.ID] {
		rt.mu.Unlock()
		return nil
	}
	rt.active[app.ID] = true
	rt.mu.Unlock()
	release := func() { rt.mu.Lock(); delete(rt.active, app.ID); rt.mu.Unlock() }
	defer func() {
		if startErr != nil {
			release()
		}
	}()
	if e := prepareRuntimeTemp(rt.Config, app.ID); e != nil {
		return e
	}
	if app.ID == "chat" {
		rt.progress.Step(app.ID, "running", "Preparing Chat's separate browser address and existing MyAccounts connection")
		hostingContext, cancelHosting := context.WithTimeout(ctx, 90*time.Second)
		if err := rt.ensureChatHosting(hostingContext); err != nil {
			log := &platform.Log{Path: filepath.Join(rt.Config.Data, "logs", "chat-hosting.log")}
			_, _ = log.Write([]byte(err.Error() + "\n"))
		}
		cancelHosting()
		identityContext, cancel := context.WithTimeout(ctx, 25*time.Second)
		err := rt.prepareChatIdentity(identityContext)
		cancel()
		if err != nil {
			return startupStage("chat-sign-in", "Chat could not connect its separate browser address to MyAccounts. Retry; check logs/chat.log if it continues.", err)
		}
	}
	if app.ID == "vault" {
		rt.progress.Step(app.ID, "running", "Preparing My Vault's permanent secure address")
		hostingContext, cancelHosting := context.WithTimeout(ctx, 90*time.Second)
		if err := rt.ensureVaultHosting(hostingContext); err != nil {
			rt.progress.Step(app.ID, "running", "Remote Vault setup needs attention; local access is retained")
			log := &platform.Log{Path: filepath.Join(rt.Config.Data, "logs", "vault-hosting.log")}
			_, _ = log.Write([]byte(err.Error() + "\n"))
		}
		cancelHosting()
		identityContext, cancel := context.WithTimeout(ctx, 20*time.Second)
		err := rt.prepareVaultIdentity(identityContext)
		cancel()
		if err != nil {
			// An optional identity provider must never block independent vault access.
			rt.progress.Step(app.ID, "running", "MyAccounts connection needs attention; starting independent vault access")
		}
	}
	if app.ID == "music" {
		if e := prepareMusicTemp(rt.Config); e != nil {
			return e
		}
	}
	if app.ID == "forms" {
		if e := rt.ensureFormsRecoveryAccess(ctx); e != nil {
			return fmt.Errorf("My Forms could not connect its private Drive source: %w", e)
		}
	}
	if app.ID == "notes" {
		if e := ensureNotesConfig(rt.Config); e != nil {
			return e
		}
	}
	if app.ID == "drive" {
		if e := ensureWardrobeDriveSource(rt.Config); e != nil {
			return e
		}
		if e := ensureClipsDriveSource(rt.Config); e != nil {
			return e
		}
		if e := ensureMyAIDriveSource(rt.Config); e != nil {
			return e
		}
		if e := ensureSocialDriveSource(rt.Config); e != nil {
			return e
		}
		if e := ensureTicketsDriveSource(rt.Config); e != nil {
			return e
		}
		if e := ensureFormsDriveSource(rt.Config); e != nil {
			return e
		}
	}
	if app.ID == "my-tube" {
		if e := ensureMyTubeConfig(rt.Config); e != nil {
			return e
		}
	}
	if usesShared(rt.Config, app.ID) {
		if e := rt.ensureShared(ctx); e != nil {
			return startupStage("shared-backend", "The background service used by Calendar and Contacts could not start. Repair Workspace with the latest installer, then retry. See shared/startup.log and shared/engine.log.", e)
		}
	}
	if app.ID == "mail" && !usesShared(rt.Config, "mail") {
		// The standalone Mail wrapper extracts its engine into this documented
		// private runtime folder. It needs the same native prerequisites.
		if e := prepareNativeRuntime(rt.Config, filepath.Join(rt.Config.Data, "mail", "runtime")); e != nil {
			return startupStage("mail-runtime", "Mail's Windows runtime needs repair with the latest installer.", e)
		}
	}
	if app.ID == "clips" {
		if e := rt.verifyClipsStorage(ctx, true); e != nil {
			return e
		}
	}
	if app.ID == "myai" {
		if e := rt.verifyMyAIStorage(ctx, true); e != nil {
			return e
		}
	}
	if app.ID == "social" {
		if e := rt.verifySocialStorage(ctx, true); e != nil {
			return e
		}
	}
	rt.progress.Step(app.ID, "running", "Verifying the app and starting its process")
	held, e := platform.LockedBinary(filepath.Join(rt.Config.Programs, filepath.FromSlash(app.Executable)), rt.Config.Catalog.Packages[app.Package].SHA256)
	if e != nil {
		return e
	}
	closePayloads, e := lockRemotePayloads(rt.Config, app)
	if e != nil {
		held.Close()
		return e
	}
	cmd := rt.command(app)
	// Each app owns its process tree. A failed health check or retry must not
	// leave an old child listening, or terminate unrelated healthy apps.
	appJob, e := platform.NewJob()
	if e != nil {
		closePayloads()
		held.Close()
		return e
	}
	supervised := false
	var exited chan struct{}
	defer func() {
		if !supervised {
			appJob.Close()
			if exited != nil {
				<-exited
			}
			held.Close()
			closePayloads()
		}
	}()
	if e = startWithMemoryRetry(ctx, func() error { return appJob.Start(cmd) }, func() {
		rt.progress.Step(app.ID, "running", "Windows is low on available memory. Waiting briefly before trying again.")
		cmd = rt.command(app)
	}); e != nil {
		return e
	}
	done := make(chan error, 1)
	exited = make(chan struct{})
	rt.children.Add(1)
	go func(cmd *exec.Cmd, exited chan struct{}) {
		defer rt.children.Done()
		defer close(exited)
		done <- cmd.Wait()
	}(cmd, exited)
	rt.set(app.ID, "starting")
	health := app.Health
	if health == "" {
		health = "/"
	}
	startupTimeout := 90 * time.Second
	if app.ID == "gitea" || app.ID == "mail" || app.ID == "chat" {
		startupTimeout = 3 * time.Minute
	}
	if e = WaitHTTPDetailed(ctx, "http://"+appLoopbackAddress(app, "localhost")+health, startupTimeout, done, func(detail string) { rt.progress.Step(app.ID, "running", detail) }); e != nil {
		return e
	}
	rt.set(app.ID, "running")
	rt.progress.Step(app.ID, "done", "App health check passed")
	if app.ID == "vault" {
		rt.vaultHostingProgress(ctx, app)
	}
	if app.ID == "chat" {
		rt.chatHostingProgress(ctx)
	}
	if app.ID == "mail" && rt.Config.HostingDomain != "" && !usesShared(rt.Config, "mail") {
		rt.mailHostingProgress(ctx, app)
	}
	rt.supervisors.Add(1)
	supervised = true
	go func() {
		defer rt.supervisors.Done()
		defer func() { appJob.Close(); <-exited; held.Close(); closePayloads(); release() }()
		delay := time.Second
		for {
			select {
			case <-ctx.Done():
				return
			case <-done:
				rt.set(app.ID, "restarting")
			}
			select {
			case <-ctx.Done():
				return
			case <-time.After(delay):
			}
			if ctx.Err() != nil {
				return
			}
			if app.ID == "music" {
				if e := prepareMusicTemp(rt.Config); e != nil {
					rt.appFailed(app, e)
					return
				}
			}
			cmd = rt.command(app)
			if e := startWithMemoryRetry(ctx, func() error { return appJob.Start(cmd) }, func() { cmd = rt.command(app) }); e != nil {
				rt.appFailed(app, e)
				return
			}
			exited = make(chan struct{})
			rt.children.Add(1)
			go func(cmd *exec.Cmd, exited chan struct{}) {
				defer rt.children.Done()
				defer close(exited)
				done <- cmd.Wait()
			}(cmd, exited)
			if delay < 30*time.Second {
				delay *= 2
			}
			if e := WaitHTTPDetailed(ctx, "http://"+appLoopbackAddress(app, "localhost")+health, startupTimeout, done, func(detail string) { rt.progress.Step(app.ID, "running", detail) }); e != nil {
				if ctx.Err() == nil {
					rt.appFailed(app, e)
				}
				return
			}
			rt.set(app.ID, "running")
			rt.progress.Step(app.ID, "done", "App health check passed")
		}
	}()
	return nil
}
func (rt *Runtime) startTunnel(ctx context.Context) error {
	if e := prepareRuntimeTemp(rt.Config, "cloudflare"); e != nil {
		return e
	}
	p, ok := rt.Config.Catalog.Packages["cloudflared"]
	if !ok {
		return errors.New("connector is absent from this bundle")
	}
	held, e := platform.LockedBinary(filepath.Join(rt.Config.Programs, p.File), p.SHA256)
	if e != nil {
		return e
	}
	config := filepath.Join(rt.Config.Data, "cloudflared.yml")
	if e = platform.AtomicWrite(config, []byte("loglevel: error\n")); e != nil {
		held.Close()
		return e
	}
	metrics, e := cloudflareMetricsAddress()
	if e != nil {
		held.Close()
		return e
	}
	cmd := cloudflareCommand(rt.Config, rt.Secrets, filepath.Join(rt.Config.Programs, p.File), config, metrics)
	log := &platform.Log{Path: filepath.Join(rt.Config.Data, "logs", "cloudflare.log")}
	_, _ = fmt.Fprintln(log, "Starting the dedicated Workspace secure connector")
	cmd.Stdout = log
	cmd.Stderr = log
	if e = rt.tunnelJob.Start(cmd); e != nil {
		held.Close()
		return e
	}
	go func() {
		defer held.Close()
		e := cmd.Wait()
		_, _ = fmt.Fprintf(log, "Workspace secure connector exited: %v\n", e)
		rt.tunnelExit <- e
		rt.set("cloudflare", "stopped: see logs")
	}()
	if e = waitCloudflareReady(ctx, metrics, rt.tunnelExit); e != nil {
		return fmt.Errorf("the Workspace Cloudflare connector did not connect: %w", e)
	}
	rt.set("cloudflare", "running")
	return nil
}
func Stop(ctx context.Context, c Config) error {
	var control map[string]string
	if e := platform.LoadSecret(filepath.Join(c.Data, "control.dpapi"), &control); e != nil {
		return e
	}
	req, _ := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("http://localhost:%d/_control/stop", c.Port), nil)
	req.Header.Set("Authorization", "Bearer "+control["token"])
	resp, e := (&http.Client{Timeout: 10 * time.Second}).Do(req)
	if e != nil {
		return e
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return errors.New("runtime refused stop")
	}
	deadline := time.Now().Add(15 * time.Second)
	for time.Now().Before(deadline) {
		lock, e := platform.Lock(filepath.Join(c.Data, "runtime.lock"))
		if e == nil {
			lock.Close()
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(100 * time.Millisecond):
		}
	}
	return errors.New("suite is still stopping; inspect launcher and app logs")
}

// Only called while holding operations, or during initial startup.
func (rt *Runtime) startApps(ctx context.Context, publicCheck bool) error {
	appContext, cancel := context.WithCancel(ctx)
	rt.appCancel = cancel
	rt.appContext = appContext
	apps, err := rt.Config.Catalog.Order()
	if err != nil {
		return err
	}
	err = rt.startAvailable(appContext, apps, func(ctx context.Context, app catalog.App) error {
		if err := rt.start(ctx, app); err != nil {
			return err
		}
		if app.ID == "accounts" && publicCheck && rt.Config.Tunnel {
			rt.progress.Step("public-accounts", "running", "Waiting for the secure sign-in connection")
			if err = WaitHTTPDetailed(appContext, rt.Config.Issuer+"/healthz", 5*time.Minute, rt.tunnelExit, func(detail string) { rt.progress.Step("public-accounts", "running", detail) }); err != nil {
				return err
			}
			rt.progress.Step("public-accounts", "done", "Your secure sign-in address is reachable")
		}
		return nil
	})
	if err != nil {
		return err
	}
	if _, ok := rt.Config.Catalog.Find("mail"); ok && !usesShared(rt.Config, "mail") {
		rt.appTasks.Add(1)
		go func() { defer rt.appTasks.Done(); rt.maintainMailboxes(appContext) }()
	}
	if _, ok := rt.Config.Catalog.Find("chat"); ok {
		rt.appTasks.Add(1)
		go func() { defer rt.appTasks.Done(); rt.maintainChatDirectory(appContext) }()
	}
	return nil
}
func (rt *Runtime) stopApps() error {
	if rt.appCancel != nil {
		rt.appCancel()
	}
	// Let supervisors leave their restart loops before closing the job handle.
	rt.supervisors.Wait()
	stopContext, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	err := rt.job.Stop(stopContext)
	rt.job.Close()
	rt.children.Wait()
	rt.appTasks.Wait()
	return err
}
