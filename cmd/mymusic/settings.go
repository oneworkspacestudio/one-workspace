package main

import (
	"errors"
	"net/http"
	"os"
	"strings"
	"sync"

	"github.com/oneworkspacestudio/one-workspace/internal/platform"
	"github.com/oneworkspacestudio/one-workspace/pkg/apphost"
)

type engineSettings struct {
	Engine      string
	ACEKey      string
	DeepSeekKey string
}

type engineSettingsStore struct {
	mu    sync.Mutex
	path  string
	value engineSettings
}

func openEngineSettings(path string, defaults engineSettings) (*engineSettingsStore, error) {
	store := &engineSettingsStore{path: path, value: defaults}
	if err := platform.LoadSecret(path, &store.value); err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, errors.New("could not read Vuno engine settings")
	}
	if !validEngine(store.value.Engine) {
		return nil, errors.New("use a loopback HTTP origin for the Vuno engine")
	}
	return store, nil
}

func (s *engineSettingsStore) snapshot() engineSettings {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.value
}

func (s *engineSettingsStore) handler(onSaved func(*http.Request)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Engine              string
			ACEKey, DeepSeekKey *string
		}
		if !apphost.Decode(w, r, &input) {
			return
		}
		engine := strings.TrimSpace(input.Engine)
		if !validEngine(engine) || !validKey(input.ACEKey) || !validKey(input.DeepSeekKey) {
			apphost.Problem(w, 400, "Use a loopback HTTP origin and valid API keys")
			return
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		next := s.value
		next.Engine = engine
		if input.ACEKey != nil {
			next.ACEKey = strings.TrimSpace(*input.ACEKey)
		}
		if input.DeepSeekKey != nil {
			next.DeepSeekKey = strings.TrimSpace(*input.DeepSeekKey)
		}
		if err := platform.SaveSecret(s.path, next); err != nil {
			apphost.Problem(w, 500, "Could not save engine settings")
			return
		}
		s.value = next
		if onSaved != nil {
			onSaved(r)
		}
		apphost.JSON(w, 200, map[string]bool{"saved": true})
	}
}

func validKey(value *string) bool {
	return value == nil || len(*value) <= 1024 && !strings.ContainsAny(*value, "\r\n\x00")
}
