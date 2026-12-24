package main

import (
	"log"

	"github.com/oneworkspacestudio/one-workspace/internal/pipkinvoice"
	"github.com/oneworkspacestudio/one-workspace/pkg/apphost"
)

func main() {
	config := apphost.Config{
		ID: "pipkin", Name: "Pipkin Voice Studio", Version: pipkinvoice.Version,
		Listen:           "127.0.0.1:9053",
		RestoreFiles:     []string{"studio/voices", "studio/jobs"},
		RestoreDatabases: []string{"studio/studio.sqlite"},
	}
	if err := apphost.Main(config, nil, pipkinvoice.Register); err != nil {
		log.Fatal(err)
	}
}
