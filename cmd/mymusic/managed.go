package main

import (
	"errors"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"

	"github.com/oneworkspacestudio/one-workspace/pkg/apphost"
)

func runManaged() error {
	// The no-argument launch remains a loopback-only desktop app. Workspace
	// launches the same binary with its supervised apphost arguments.
	ui, err := fs.Sub(assets, "web")
	if err != nil {
		return err
	}
	cfg := apphost.Config{ID: "mymusic", Name: "Vuno", Version: version, Listen: "127.0.0.1:9049", RestoreFiles: []string{"audio", "engine-settings"}}
	return apphost.Main(cfg, ui, func(h *apphost.Host) (apphost.Application, error) {
		if h.Config.Issuer == "" {
			return nil, errors.New("configure the MyAccounts client before starting managed Vuno")
		}
		return nil, registerManaged(h)
	})
}

func registerManaged(h *apphost.Host) error {
	dir := filepath.Join(h.Config.Data, "audio")
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	h.BackupPaths = append(h.BackupPaths, "audio", "engine-settings")

	settings, err := openEngineSettings(filepath.Join(h.Config.Data, "engine-settings"), engineSettings{Engine: defaultEngine})
	if err != nil {
		return err
	}
	app := application{dir: dir, config: settings.snapshot, freeze: &h.Freeze}
	app.register(h.Mux, h.Owner)
	h.Mux.HandleFunc("PUT /api/settings", h.Owner(settings.handler(func(r *http.Request) {
		h.Audit(apphost.Current(r).User.ID, "settings-updated", "mymusic-engine")
	})))
	return nil
}
