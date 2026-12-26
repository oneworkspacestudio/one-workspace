package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type assistTransport func(*http.Request) (*http.Response, error)

func (f assistTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestStandaloneSettingsAndCombinedDraft(t *testing.T) {
	const key = "fixture-deepseek-key"
	const idea = "An original song about a lighthouse at dawn"
	dir := t.TempDir()
	path := filepath.Join(dir, "engine-settings")
	defaults := engineSettings{Engine: defaultEngine, ACEKey: "fixture-engine-key", DeepSeekKey: "environment-default"}
	store, err := openEngineSettings(path, defaults)
	if err != nil {
		t.Fatal(err)
	}
	save := func(store *engineSettingsStore, body string) {
		t.Helper()
		r := httptest.NewRequest(http.MethodPut, "/api/settings", strings.NewReader(body))
		w := httptest.NewRecorder()
		store.handler(nil)(w, r)
		if w.Code != 200 || strings.Contains(w.Body.String(), key) {
			t.Fatalf("settings save returned %d: %s", w.Code, w.Body)
		}
	}
	save(store, `{"Engine":"http://127.0.0.1:8001","DeepSeekKey":"fixture-deepseek-key"}`)
	sealed, err := os.ReadFile(path)
	if err != nil || bytes.Contains(sealed, []byte(key)) {
		t.Fatal("settings file did not protect the key")
	}
	restarted, err := openEngineSettings(path, defaults)
	if err != nil || restarted.snapshot().DeepSeekKey != key || restarted.snapshot().ACEKey != defaults.ACEKey {
		t.Fatal("restart did not preserve the saved settings")
	}
	old := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = old })
	calls := 0
	http.DefaultTransport = assistTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.URL.String() != "https://api.deepseek.com/chat/completions" || r.Header.Get("Authorization") != "Bearer "+key {
			t.Fatal("assistant did not use the configured key and DeepSeek endpoint")
		}
		var payload struct {
			Model          string
			ResponseFormat map[string]string `json:"response_format"`
			Messages       []map[string]string
		}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			t.Fatal(err)
		}
		if payload.Model != "deepseek-flash" || payload.ResponseFormat["type"] != "json_object" || len(payload.Messages) != 2 || payload.Messages[1]["content"] != idea {
			t.Fatalf("unexpected draft request: %+v", payload)
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(
			`{"choices":[{"message":{"content":"{\"brief\":\"Soft synths and a slow drum pulse\",\"lyrics\":\"[Verse 1]\\nThe morning finds the shore\"}"},"finish_reason":"stop"}]}`,
		))}, nil
	})
	app := application{config: restarted.snapshot, dir: dir}
	requestDraft := func() *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		r := httptest.NewRequest(http.MethodPost, "/api/assist", strings.NewReader(`{"Prompt":"`+idea+`","Mode":"both"}`))
		app.routes().ServeHTTP(w, r)
		return w
	}
	w := requestDraft()
	var draft assistantDraft
	if err := json.Unmarshal(w.Body.Bytes(), &draft); err != nil || w.Code != 200 || draft.Brief == "" || !strings.HasPrefix(draft.Lyrics, "[Verse 1]\n") {
		t.Fatalf("combined draft returned %d: %s", w.Code, w.Body)
	}
	save(restarted, `{"Engine":"http://127.0.0.1:8001","DeepSeekKey":""}`)
	cleared, err := openEngineSettings(path, defaults)
	if err != nil || cleared.snapshot().DeepSeekKey != "" {
		t.Fatal("clearing the saved key did not survive restart")
	}
	w = requestDraft()
	if w.Code != 400 || calls != 1 {
		t.Fatalf("no-key draft returned %d after %d API requests", w.Code, calls)
	}
}
