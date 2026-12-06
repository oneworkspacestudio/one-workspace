package suite

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/oneworkspacestudio/one-workspace/internal/catalog"
	"github.com/oneworkspacestudio/one-workspace/pkg/apphost"
)

func TestWardrobeDriveSourceAndSelection(t *testing.T) {
	base := t.TempDir()
	c := Config{
		Data: filepath.Join(base, "private"), Files: filepath.Join(base, "files"),
		Catalog: catalog.Catalog{Apps: []catalog.App{{ID: "wardrobe"}}},
	}
	if catalog.DefaultInstall("wardrobe") || !foundationApp("wardrobe") || !knownUpdateStorageProfile("wardrobe") {
		t.Fatal("unexpected Wardrobe selection, identity or recovery contract")
	}
	driveConfig := filepath.Join(c.Data, "drive", "config.yaml")
	if err := os.MkdirAll(filepath.Dir(driveConfig), 0700); err != nil {
		t.Fatal(err)
	}
	save := func(path string) {
		t.Helper()
		data, err := json.Marshal(map[string]any{"server": map[string]any{"sources": []any{map[string]any{"name": "My Drive", "path": path}}}})
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(driveConfig, data, 0600); err != nil {
			t.Fatal(err)
		}
	}
	save(c.Files)
	if err := ensureWardrobeDriveSource(c); err != nil {
		t.Fatal(err)
	}
	if err := wardrobePhotos.verify(c, false); err != nil {
		t.Fatal(err)
	}
	if err := apphost.PrepareData(appWorkingDir(c, "wardrobe"), "wardrobe"); err != nil {
		t.Fatalf("photo source was created before apphost initialization: %v", err)
	}
	config := wardrobePhotos.config(c)["config"].(map[string]any)
	if config["defaultEnabled"].(bool) {
		t.Fatal("private photos were granted by default")
	}
	save(c.Data)
	if err := ensureWardrobeDriveSource(c); err == nil {
		t.Fatal("broad alias to private photos was accepted")
	}
	if wardrobePhotos.capability("synthetic") == clipsCapability("synthetic") {
		t.Fatal("capability can cross scoped sources")
	}
}
