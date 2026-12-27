package suite

import (
	"errors"
	"fmt"
	"github.com/oneworkspacestudio/one-workspace/internal/catalog"
	"github.com/oneworkspacestudio/one-workspace/internal/platform"
	"net"
	"net/mail"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

type Config struct {
	Schema        int             `json:"schema"`
	Version       string          `json:"version"`
	Programs      string          `json:"programs"`
	Data          string          `json:"data"`
	Files         string          `json:"files"`
	Origin        string          `json:"origin"`
	Issuer        string          `json:"issuer"`
	Port          int             `json:"port"`
	Owner         string          `json:"owner"`
	Autostart     bool            `json:"autostart"`
	Tunnel        bool            `json:"tunnel"`
	Catalog       catalog.Catalog `json:"catalog"`
	HostingDomain string          `json:"hostingDomain,omitempty"`
	DNSZoneID     string          `json:"dnsZoneId,omitempty"`
}
type Client struct {
	ID     string `json:"id"`
	Secret string `json:"secret"`
}
type Secrets struct {
	AdminEmail       string            `json:"adminEmail"`
	AdminPassword    string            `json:"adminPassword"`
	RecoveryPassword string            `json:"recoveryPassword"`
	Clients          map[string]Client `json:"clients"`
	TunnelToken      string            `json:"tunnelToken,omitempty"`
	HostingToken     string            `json:"hostingToken,omitempty"`
	MailDNSToken     string            `json:"mailDnsToken,omitempty"`
}
type Request struct {
	Reinstall       bool     `json:"reinstall,omitempty"`
	ReinstallReview string   `json:"reinstallReview,omitempty"`
	NoShortcuts     bool     `json:"noShortcuts,omitempty"`
	SelectedApps    []string `json:"selectedApps,omitempty"`
	Offline         bool     `json:"-"`
	Folder          string   `json:"folder,omitempty"`
	Programs        string   `json:"programs"`
	Data            string   `json:"data"`
	Files           string   `json:"files"`
	Name            string   `json:"name"`
	Email           string   `json:"email"`
	Password        string   `json:"password"`
	Confirm         string   `json:"confirm"`
	Port            int      `json:"port"`
	Mode            string   `json:"mode"`
	Origin          string   `json:"origin"`
	Issuer          string   `json:"issuer"`
	Photos          bool     `json:"photos"`
	Autostart       bool     `json:"autostart"`
	CFToken         string   `json:"cfToken"`
	AccountID       string   `json:"accountId"`
	ZoneID          string   `json:"zoneId"`
	Authorize       bool     `json:"authorize"`
	Domain          string   `json:"domain,omitempty"`
	CFCertFile      string   `json:"-"`
	ReplaceDNS      bool     `json:"replaceDNS,omitempty"`
	DNSReview       string   `json:"dnsReview,omitempty"`
}

func (r Request) Validate() error {
	if r.Domain != "" {
		domain, e := NormalizeDomain(r.Domain)
		if e != nil || domain != r.Domain {
			return errors.New("enter a valid lowercase hosting domain")
		}
	}
	if r.Name == "" || len(r.Name) > 100 {
		return errors.New("enter your name")
	}
	email, e := mail.ParseAddress(r.Email)
	if e != nil || email.Address != r.Email {
		return errors.New("enter a valid email address")
	}
	if len(r.Password) < 8 || len(r.Password) > 128 || r.Password != r.Confirm {
		return errors.New("use matching passwords of 8 to 128 characters")
	}
	if r.Port < 1024 || r.Port > 65530 {
		return errors.New("choose a base port between 1024 and 65530")
	}
	if r.Mode != "local" && r.Mode != "manual" && r.Mode != "cloudflare" {
		return errors.New("choose local, manual HTTPS or Cloudflare")
	}
	for _, p := range []string{r.Programs, r.Data, r.Files} {
		if !filepath.IsAbs(p) || filepath.Dir(filepath.Clean(p)) == filepath.Clean(p) {
			return errors.New("choose dedicated absolute folders rather than drive roots")
		}
	}
	a, b, c := strings.ToLower(filepath.Clean(r.Programs)), strings.ToLower(filepath.Clean(r.Data)), strings.ToLower(filepath.Clean(r.Files))
	if a == b || a == c || b == c || strings.HasPrefix(a, b+string(os.PathSeparator)) || strings.HasPrefix(b, a+string(os.PathSeparator)) {
		return errors.New("program, private data and files folders must be separate")
	}
	for _, pair := range [][2]string{{a, c}, {b, c}, {c, a}, {c, b}} {
		if strings.HasPrefix(pair[0], pair[1]+string(os.PathSeparator)) {
			return errors.New("program, private data and files folders must not contain each other")
		}
	}
	if r.Mode != "local" {
		for _, raw := range []string{r.Origin, r.Issuer} {
			u, e := url.Parse(raw)
			if e != nil || u.Scheme != "https" || u.Hostname() == "" || u.Port() != "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || (u.Path != "" && u.Path != "/") {
				return errors.New("public addresses must be HTTPS origins without paths or ports")
			}
		}
		if strings.EqualFold(strings.TrimRight(r.Origin, "/"), strings.TrimRight(r.Issuer, "/")) {
			return errors.New("Workspace and Accounts need distinct hostnames")
		}
	}
	if r.Mode == "cloudflare" && (!r.Authorize || r.CFToken == "" || !regexp.MustCompile(`^[a-fA-F0-9]{32}$`).MatchString(r.AccountID) || !regexp.MustCompile(`^[a-fA-F0-9]{32}$`).MatchString(r.ZoneID)) {
		return errors.New("authorize a dedicated tunnel and supply its scoped Cloudflare account, zone and API token")
	}
	return nil
}
func NewConfig(r Request, c catalog.Catalog) Config {
	conf := Config{Schema: 1, Version: c.Version, Programs: filepath.Clean(r.Programs), Data: filepath.Clean(r.Data), Files: filepath.Clean(r.Files), Port: r.Port, Autostart: r.Autostart, Tunnel: r.Mode == "cloudflare", Catalog: c}
	conf.Origin = fmt.Sprintf("http://localhost:%d", r.Port)
	conf.Issuer = fmt.Sprintf("http://localhost:%d", r.Port+1)
	if r.Mode != "local" {
		conf.Origin = strings.ToLower(strings.TrimRight(r.Origin, "/"))
		conf.Issuer = strings.ToLower(strings.TrimRight(r.Issuer, "/"))
	}
	apps := []catalog.App{}
	for _, app := range conf.Catalog.Apps {
		if app.Kind == "process" {
			app.Port += r.Port - 8990
		}
		switch app.ID {
		case "accounts":
			app.Port = r.Port + 1
		case "drive":
			app.Port = r.Port + 2
		case "photos":
			app.Port = r.Port + 3
		case "gitea":
			app.Port = r.Port + 4
		case "music":
			app.Port = r.Port + 5
		case "mail":
			app.Port = r.Port + 6
		case "calendar":
			app.Port = r.Port + 9
		case "contacts":
			app.Port = r.Port + 10
		case "notes":
			app.Port = r.Port + 12
		case "my-tube":
			app.Port = r.Port + 13
		case "vault":
			app.Port = r.Port + 14
		case "chat":
			app.Port = r.Port + 16
		case "maps":
			app.Port = r.Port + 25
		case "cinema":
			app.Port = r.Port + 30
		case "myai":
			app.Port = r.Port + 29
		case "my3d":
			app.Port = r.Port + 28
		case "create":
			app.Port = r.Port + 27
		case "meet":
			app.Port = r.Port + 26
		case "clips":
			app.Port = r.Port + 24
		case "social":
			app.Port = r.Port + 23
		case "tasks":
			app.Port = r.Port + 18
		case "pdf":
			app.Port = r.Port + 19
		case "monitor":
			app.Port = r.Port + 20
		case "push":
			app.Port = r.Port + 31
		case "shield":
			app.Port = r.Port + 32
		case "forms":
			app.Port = r.Port + 33
		case "finance":
			app.Port = r.Port + 34
		case "remote":
			app.Port = r.Port + 35
		case "authenticator":
			app.Port = r.Port + 37
		case "tickets":
			app.Port = r.Port + 36
		case "news":
			app.Port = r.Port + 40
		case "pet":
			app.Port = r.Port + 56
		case "sunnymoon":
			app.Port = r.Port + 57
		case "froststock":
			app.Port = r.Port + 58
		case "beacon":
			app.Port = r.Port + 62
		case "pipkin":
			app.Port = r.Port + 63
		case "myagent":
			app.Port = r.Port + 64
		case "wardrobe":
			app.Port = r.Port + 61
		case "fieldnotes":
			app.Port = r.Port + 60
		case "mymusic":
			app.Port = r.Port + 59
		case "gamestudio":
			app.Port = r.Port + 55
		case "podcasts":
			app.Port = r.Port + 54
		case "commute":
			app.Port = r.Port + 50
		case "books":
			app.Port = r.Port + 39
		case "websearch":
			app.Port = r.Port + 53
		case "aiservice":
			app.Port = r.Port + 52
		case "survival":
			app.Port = r.Port + 51
		case "voice":
			app.Port = r.Port + 38
		case "search":
			app.Port = r.Port + 21
		case "hosting":
			app.Port = r.Port + 17
		}
		apps = append(apps, app)
	}
	conf.Catalog.Apps = apps
	if r.Domain != "" && r.Mode == "cloudflare" {
		conf.HostingDomain = r.Domain
		conf.DNSZoneID = r.ZoneID
	}
	return conf
}
func Load(data string) (Config, Secrets, error) {
	var c Config
	var s Secrets
	e := platform.LoadJSON(filepath.Join(data, "workspace.json"), &c)
	if e != nil {
		return c, s, e
	}
	if c.Schema != 1 {
		return c, s, errors.New("unsupported workspace state")
	}
	if e = c.Catalog.Validate(); e != nil {
		return c, s, e
	}
	e = platform.LoadSecret(filepath.Join(data, "secrets.dpapi"), &s)
	return c, s, e
}
func Save(c Config, s Secrets) error {
	if e := platform.SaveSecret(filepath.Join(c.Data, "secrets.dpapi"), s); e != nil {
		return e
	}
	return platform.SaveJSON(filepath.Join(c.Data, "workspace.json"), c)
}

// A fresh installation can choose another base before any identities, addresses
// or app settings are written. Check every app and auxiliary TCP/UDP port as a
// group so moving the portal alone cannot leave a later app unable to start.
func availableInstallConfig(r Request, cat catalog.Catalog) (Config, error) {
	c := NewConfig(r, cat)
	first := CheckPorts(c)
	if first == nil {
		return c, nil
	}
	// Stay below Meet's media-port ceiling. Trying separate 32-port blocks also
	// avoids repeatedly probing the same busy application's neighbouring ports.
	const low, high, stride = 1024, 63974, 32
	base := r.Port
	for attempts := 0; attempts < (high-low)/stride+1; attempts++ {
		base += stride
		if base > high {
			base = low
		}
		r.Port = base
		candidate := NewConfig(r, cat)
		if CheckPorts(candidate) == nil {
			return candidate, nil
		}
	}
	return Config{}, fmt.Errorf("could not find an available set of Workspace ports; choose another base port or close unused services: %w", first)
}

func CheckPorts(c Config) error {
	ports := []int{c.Port}
	var froststockAddress string
	mediaUDP := []int{}
	if SharedEnabled(c) && !sharedOwnsPort(c) {
		ports = append(ports, c.Port+11)
	}
	for _, a := range c.Catalog.Apps {
		if a.Kind == "process" {
			if a.ID == "froststock" {
				froststockAddress = appLoopbackAddress(a, "127.0.0.1")
				continue
			}
			ports = append(ports, a.Port)
			if a.ID == "remote" {
				if a.Port > 65300 {
					return errors.New("My Remote needs two private service ports; choose a lower Workspace base port")
				}
				ports = append(ports, a.Port+101, a.Port+102)
			}
			if a.ID == "meet" {
				if a.Port > 64000 {
					return errors.New("My Meet needs media ports above its app port; choose a Workspace base port below 63975")
				}
				ports = append(ports, a.Port+1000, a.Port+1002)
				mediaUDP = append(mediaUDP, a.Port+1001)
			}
			if a.ID == "vault" {
				ports = append(ports, a.Port+1)
			}
			if a.ID == "mail" && !usesShared(c, "mail") {
				ports = append(ports, a.Port+1, a.Port+2)
			}
		}
	}
	listeners := []net.Listener{}
	defer func() {
		for _, l := range listeners {
			l.Close()
		}
	}()
	for _, p := range ports {
		if p > 65535 {
			return errors.New("Workspace port range exceeds 65535; choose a lower base port")
		}
		l, e := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", p))
		if e != nil {
			return fmt.Errorf("TCP port %d is unavailable: %w", p, e)
		}
		listeners = append(listeners, l)
	}
	if froststockAddress != "" {
		l, e := net.Listen("tcp6", froststockAddress)
		if e != nil {
			return fmt.Errorf("Froststock address %s is unavailable: %w", froststockAddress, e)
		}
		listeners = append(listeners, l)
	}
	for _, p := range mediaUDP {
		l, e := net.ListenPacket("udp4", fmt.Sprintf("0.0.0.0:%d", p))
		if e != nil {
			return fmt.Errorf("My Meet media UDP port %d is unavailable: %w", p, e)
		}
		l.Close()
	}
	return nil
}
