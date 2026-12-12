package main

import (
	"os"

	"github.com/oneworkspacestudio/one-workspace/internal/beacondot"
	"github.com/oneworkspacestudio/one-workspace/pkg/apphost"
)

func main() {
	config := apphost.Config{ID: "beacon", Name: "Beacon Dot", Version: beacondot.Version, Listen: "127.0.0.1:9052"}
	if err := apphost.Main(config, nil, beacondot.Register); err != nil {
		apphost.Report(err)
		os.Exit(1)
	}
}
