package main

import (
	"errors"
	"os"
	"path/filepath"
	"syscall"

	"golang.org/x/sys/windows"
)

func engineConnectionRefused(err error) bool {
	return errors.Is(err, windows.WSAECONNREFUSED) || errors.Is(err, syscall.ECONNREFUSED)
}

func launchLocalEngine() error {
	config, err := os.UserConfigDir()
	if err != nil {
		return err
	}
	shortcut := filepath.Join(config, "Microsoft", "Windows", "Start Menu", "Programs", "ACE-Step for Vuno.lnk")
	if _, err := os.Stat(shortcut); errors.Is(err, os.ErrNotExist) {
		return errors.New("the ACE-Step for Vuno Start menu launcher is missing. Set up the local engine launcher and try again")
	} else if err != nil {
		return err
	}
	path, err := windows.UTF16PtrFromString(shortcut)
	if err != nil {
		return err
	}
	return windows.ShellExecute(0, nil, path, nil, nil, windows.SW_HIDE)
}
