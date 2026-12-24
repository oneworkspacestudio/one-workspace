package pipkinvoice

import (
	"archive/zip"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

const runtimeLimit = 800 << 20

func prepareRuntime(archive, root string) (string, error) {
	file, err := os.Open(archive)
	if err != nil {
		return "", fmt.Errorf("open the managed Voice Studio runtime: %w", err)
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return "", err
	}
	hash := sha256.New()
	if _, err := io.Copy(hash, file); err != nil {
		return "", err
	}
	version := hex.EncodeToString(hash.Sum(nil))[:24]
	destination := filepath.Join(root, "runtime-"+version)
	if _, err := os.Stat(destination); err == nil {
		return destination, checkRuntime(destination)
	} else if !os.IsNotExist(err) {
		return "", err
	}
	reader, err := zip.NewReader(file, info.Size())
	if err != nil {
		return "", err
	}
	temporary, err := os.MkdirTemp(root, ".pipkin-runtime-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(temporary)
	if err := unpackRuntime(reader.File, temporary); err != nil {
		return "", err
	}
	if err := checkRuntime(temporary); err != nil {
		return "", err
	}
	if err := os.Rename(temporary, destination); err != nil {
		return "", err
	}
	return destination, nil
}

func checkRuntime(root string) error {
	for _, relative := range []string{
		"python/python.exe", "studio/frontend/dist/index.html", "studio/voice_studio/workspace.py", "studio/voice_studio/provision.py",
	} {
		item, err := os.Lstat(filepath.Join(root, filepath.FromSlash(relative)))
		if err != nil || !item.Mode().IsRegular() {
			return fmt.Errorf("the Voice Studio runtime is missing %s", relative)
		}
	}
	return nil
}

func unpackRuntime(files []*zip.File, destination string) error {
	extracted := make(map[string]bool)
	var total uint64
	for _, entry := range files {
		name := strings.TrimSuffix(entry.Name, "/")
		key := strings.ToLower(name)
		relative := filepath.FromSlash(name)
		if !fs.ValidPath(name) || name == "." || !filepath.IsLocal(relative) ||
			strings.ContainsAny(name, ":\\") || extracted[key] ||
			entry.Mode()&os.ModeType != 0 && !entry.Mode().IsDir() {
			return errors.New("the Voice Studio runtime archive contains an invalid path")
		}
		extracted[key] = true
		if entry.UncompressedSize64 > runtimeLimit-total {
			return errors.New("the Voice Studio runtime archive exceeds its unpacking limit")
		}
		total += entry.UncompressedSize64
		target := filepath.Join(destination, relative)
		if entry.FileInfo().IsDir() {
			if err := os.MkdirAll(target, 0700); err != nil {
				return err
			}
			continue
		}
		if err := os.MkdirAll(filepath.Dir(target), 0700); err != nil {
			return err
		}
		if err := extractFile(entry, target); err != nil {
			return err
		}
	}
	return nil
}

func extractFile(entry *zip.File, target string) error {
	source, err := entry.Open()
	if err != nil {
		return err
	}
	defer source.Close()
	file, err := os.OpenFile(target, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return err
	}
	_, copyErr := io.Copy(file, source)
	closeErr := file.Close()
	if copyErr != nil {
		return copyErr
	}
	return closeErr
}
