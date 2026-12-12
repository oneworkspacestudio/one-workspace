package beacondot

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/oneworkspacestudio/one-workspace/pkg/apphost"
)

func TestWorkspaceGatewayRequiresTheCurrentAccountAndOwnerRole(t *testing.T) {
	const origin = "http://127.0.0.1:9052"
	const issuer = "https://accounts.example"
	host, err := apphost.New(apphost.Config{
		ID: "beacon", Name: "Beacon Dot", Version: Version, Data: t.TempDir(),
		Origin: origin + "/beacon", Listen: "127.0.0.1:9052",
		Issuer: issuer, ClientID: "fixture", ClientSecret: "fixture", Owner: "subject-owner",
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer host.Close()
	addSession := func(subject, token string) *http.Cookie {
		id := apphost.Identity(issuer, subject)
		if _, err := host.DB.Exec("INSERT INTO host_users (id,issuer,subject,name) VALUES (?,?,?,?)", id, issuer, subject, subject); err != nil {
			t.Fatal(err)
		}
		if _, err := host.DB.Exec("INSERT INTO host_sessions VALUES (?,?,?,?)", apphost.Hash(token), id, "fixture-csrf",
			time.Now().Add(time.Hour).UTC().Format(time.RFC3339Nano)); err != nil {
			t.Fatal(err)
		}
		return &http.Cookie{Name: "beacon_session", Value: token}
	}
	owner := addSession("subject-owner", strings.Repeat("a", 96))
	member := addSession("subject-member", strings.Repeat("b", 96))
	requests := make(chan http.Header, 4)
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests <- r.Header.Clone()
		w.WriteHeader(http.StatusNoContent)
	}))
	defer backend.Close()
	u, err := url.Parse(backend.URL)
	if err != nil {
		t.Fatal(err)
	}
	engine := &Engine{host: host, token: "fixture-bridge"}
	engine.bind()
	engine.endpoint.Store(u)

	do := func(method, path string, cookie *http.Cookie, csrf string) int {
		req := httptest.NewRequest(method, origin+"/beacon"+path, nil)
		req.Header.Set("Origin", origin)
		req.Header.Set("X-CSRF-Token", csrf)
		req.Header.Set("X-Beacon-Role", "owner")
		req.Header.Set("X-Beacon-Account", "forged-account")
		req.Header.Set("X-Beacon-Bridge", "forged-bridge")
		if cookie != nil {
			req.AddCookie(cookie)
		}
		out := httptest.NewRecorder()
		host.Handler().ServeHTTP(out, req)
		return out.Code
	}
	if status := do("GET", "/api/admin/providers", nil, ""); status != 401 {
		t.Fatalf("anonymous status %d", status)
	}
	if status := do("GET", "/api/admin/providers", member, ""); status != 403 {
		t.Fatalf("member admin status %d", status)
	}
	if status := do("POST", "/api/admin/providers", owner, "wrong"); status != 403 {
		t.Fatalf("bad CSRF status %d", status)
	}
	if status := do("POST", "/api/admin/providers", owner, "fixture-csrf"); status != 204 {
		t.Fatalf("owner admin status %d", status)
	}
	header := <-requests
	if header.Get("X-Beacon-Role") != "owner" || header.Get("X-Beacon-Account") != apphost.Identity(issuer, "subject-owner") ||
		header.Get("X-Beacon-Bridge") != "fixture-bridge" || header.Get("Cookie") != "" || header.Get("X-CSRF-Token") != "" {
		t.Fatal("The gateway forwarded untrusted identity or browser credentials")
	}
	if status := do("GET", "/api/state", member, ""); status != 204 {
		t.Fatalf("member state status %d", status)
	}
	header = <-requests
	if header.Get("X-Beacon-Role") != "member" || header.Get("X-Beacon-Account") != apphost.Identity(issuer, "subject-member") {
		t.Fatal("The member request did not use its own authenticated identity")
	}
	if status := do("POST", "/auth/logout", member, "fixture-csrf"); status != 200 {
		t.Fatalf("logout status %d", status)
	}
	if status := do("GET", "/api/state", member, ""); status != 401 {
		t.Fatalf("signed-out state status %d", status)
	}
}
