package catalog

// Categories are presentation/setup policy, not serialized launch contracts.
// Older managers strictly decode catalogs, so no new fields enter that format.
type Category struct {
	ID             string `json:"id"`
	Name           string `json:"name"`
	Description    string `json:"description"`
	DefaultInstall bool   `json:"defaultInstall"`
}

func Categories() []Category {
	return []Category{
		{"general", "General", "Everyday work and communication", true},
		{"administration", "Administration", "Accounts, protection and running your Workspace", true},
		{"development", "Creative & Development", "Creative tools, source code, AI and website hosting", false},
	}
}

func CategoryFor(id string) Category {
	index := 0
	switch id {
	case "websearch", "aiservice", "authenticator", "remote", "accounts", "backups", "monitor", "shield", "updates", "app-status":
		index = 1
	case "myagent", "pipkin", "beacon", "fieldnotes", "mymusic", "pet", "gamestudio", "podcasts", "voice", "gitea", "hosting", "myai", "my3d", "studio", "create", "slicer", "push":
		index = 2
	}
	return Categories()[index]
}

func DefaultInstall(id string) bool {
	return id != "myagent" && id != "wardrobe" && id != "websearch" && id != "commute" && id != "sunnymoon" && id != "froststock" && CategoryFor(id).DefaultInstall
}

// WantedApps preserves existing opt-ins/exclusions while adding only new defaults.
// Used both when an older installer fetches a newer catalog and during updates.
func (c Catalog) WantedApps(previous Catalog) []App {
	var out []App
	for _, app := range c.DefaultApps(previous.EffectiveSelection()) {
		_, alreadyWanted := previous.Find(app.ID)
		if alreadyWanted || DefaultInstall(app.ID) {
			out = append(out, app)
		}
	}
	return out
}
