package pipkinvoice

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/oneworkspacestudio/one-workspace/pkg/apphost"
)

func TestVoiceGatewayRequiresOwnerAndCSRF(t *testing.T) {
	const origin = "http://127.0.0.1:9053"
	const issuer = "https://accounts.example"
	host, err := apphost.New(apphost.Config{
		ID: "pipkin", Name: "Pipkin Voice Studio", Version: Version,
		Data: filepath.Join(t.TempDir(), "pipkin"), Origin: origin + "/pipkin", Listen: "127.0.0.1:9053",
		Issuer: issuer, ClientID: "fixture", ClientSecret: "fixture", Owner: "owner",
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer host.Close()
	registered, err := Register(host)
	if err != nil {
		t.Fatal(err)
	}
	app := registered.(*studio)
	headers := make(chan http.Header, 2)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		headers <- r.Header.Clone()
		w.Header().Set("Set-Cookie", "fixture=private")
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()
	destination, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	app.proxy.Store(app.reverseProxy(destination))

	session := func(subject, token string) *http.Cookie {
		id := apphost.Identity(issuer, subject)
		if _, err := host.DB.Exec("INSERT INTO host_users (id,issuer,subject,name) VALUES (?,?,?,?)", id, issuer, subject, subject); err != nil {
			t.Fatal(err)
		}
		if _, err := host.DB.Exec("INSERT INTO host_sessions VALUES (?,?,?,?)", apphost.Hash(token), id,
			"fixture-csrf", time.Now().Add(time.Hour).UTC().Format(time.RFC3339Nano)); err != nil {
			t.Fatal(err)
		}
		return &http.Cookie{Name: "pipkin_session", Value: token}
	}
	owner := session("owner", strings.Repeat("a", 96))
	member := session("member", strings.Repeat("b", 96))
	for _, test := range []struct {
		method, path, csrf string
		session            *http.Cookie
		code               int
	}{
		{"GET", "/api/jobs", "", nil, 401},
		{"GET", "/api/jobs", "", member, 403},
		{"POST", "/api/model-setup", "wrong", owner, 403},
		{"POST", "/api/model-setup", "fixture-csrf", owner, 204},
	} {
		request := httptest.NewRequest(test.method, origin+"/pipkin"+test.path, nil)
		request.Header.Set("Origin", origin)
		request.Header.Set("X-CSRF-Token", test.csrf)
		request.Header.Set("X-Pipkin-Bridge", "forged-bridge")
		request.Header.Set("Authorization", "Bearer fixture")
		if test.session != nil {
			request.AddCookie(test.session)
		}
		response := httptest.NewRecorder()
		host.Handler().ServeHTTP(response, request)
		if response.Code != test.code || response.Header().Get("Set-Cookie") != "" {
			t.Fatalf("unexpected %s %s response: %d", test.method, test.path, response.Code)
		}
	}
	if len(headers) != 1 {
		t.Fatal("only the authorised request should reach the backend")
	}
	sent := <-headers
	if sent.Get("X-Pipkin-Bridge") != app.bridge || sent.Get("Cookie") != "" ||
		sent.Get("Authorization") != "" || sent.Get("X-CSRF-Token") != "" {
		t.Fatal("the worker received browser credentials or an untrusted bridge token")
	}
}
