package main

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode"

	"golang.org/x/net/html"
)

type lyricEdition struct {
	title, alias, book, page string
	revision                 int
	digest                   string
}

// Each entry identifies an original public-domain edition. The digest pins the
// transcribed verses too, since the site can independently edit scanned-page transclusions.
var publicLyricEditions = []lyricEdition{
	{"Twinkle, Twinkle, Little Star", "The Star", "Rhymes for the Nursery (1806)", "Rhymes for the Nursery/The Star", 6414338, "244c6f42522ea5b201dbe5c2a147af6ec48a22faa10f0f80cde07dcb5131a490"},
	{"Mary Had a Little Lamb", "Mary's Lamb", "Poems for our Children (1830)", "Poems for our Children/Mary's Lamb", 14281338, "ddbff287f8a33e7538b016870aa133fb7018a4befba36a6a015fd625b8396487"},
	{"Three Blind Mice", "", "A Book of Nursery Songs and Rhymes (1895)", "A Book of Nursery Songs and Rhymes/Three blind mice! see, how they run!", 14270104, "aa86f17ce1a86348006b8539c785bdc0c888d5c3e89db14633f345827129914a"},
	{"Little Miss Muffet", "Miss Muffet", "A Book of Nursery Songs and Rhymes (1895)", "A Book of Nursery Songs and Rhymes/Little Miss Muffet", 14285069, "ff3daa7b85eb438f06f0af18cfebdbee80990edb40a03246e4e7283b9d9bcced"},
	{"Old King Cole", "", "A Book of Nursery Songs and Rhymes (1895)", "A Book of Nursery Songs and Rhymes/Old King Cole", 14270064, "44a5c3df62338a16f2e66627716e220aaa43b8c001826f768b6a9ca6810b4efd"},
	{"Simple Simon", "", "A Book of Nursery Songs and Rhymes (1895)", "A Book of Nursery Songs and Rhymes/Simple Simon met a pieman", 14270098, "451b5fb9ca32197abafdca2319ddc63cc9ed9b3ccbd4e491faddbeb19452b2b4"},
	{"Jack and Jill", "Jack and Jill Went Up the Hill", "A Book of Nursery Songs and Rhymes (1895)", "A Book of Nursery Songs and Rhymes/Jack and Jill went up the hill", 14270468, "95c296d43e6c0a9e6fef4bd601db25de55a24b3bb1240ee307ff19b11dd84f18"},
	{"Humpty Dumpty", "", "A Book of Nursery Songs and Rhymes (1895)", "A Book of Nursery Songs and Rhymes/Humpty-dumpty sat on a wall", 14286843, "feaf13906e091dc43e40ad6b490d0903ea243e630d8eb31a0e9f947f02a5d7fa"},
	{"Yankee Doodle", "Yanky Doodle", "A Book of Nursery Songs and Rhymes (1895)", "A Book of Nursery Songs and Rhymes/Yanky Doodle came to town", 14286997, "0cf9b55477609b1b41775ec30dd1f903f432d59797223770b8be2f12cbfce7f2"},
	{"Little Jack Horner", "", "A Book of Nursery Songs and Rhymes (1895)", "A Book of Nursery Songs and Rhymes/Little Jack Horner", 14269913, "99faf28a1dd8dfa427506fa4be4576364367162b57a73fc3e7e8c90289e5879f"},
	{"Peter Piper", "", "A Book of Nursery Songs and Rhymes (1895)", "A Book of Nursery Songs and Rhymes/Peter Piper picked a peck of pickled pepper", 14292556, "a404bdb390dd8349e04b2503982b380bfad610f5ffe60f64cd6d22fb22589d66"},
	{"Solomon Grundy", "", "A Book of Nursery Songs and Rhymes (1895)", "A Book of Nursery Songs and Rhymes/Solomon Grundy, born on a Monday", 14292522, "96e281f59cd82ec29bc101e3f410a47a84bad4dea5082e23384e190a6b77950c"},
}

var lookupLyricsRequest = regexp.MustCompile(`(?i)^(?:(?:please\s+|(?:can|could|would) you\s+))*(?:(?:get|find|fetch|pull|look up|show)(?: me)?\s+)?(?:the\s+)?lyrics(?:\s+(?:for|to|of|from)(?:\s+(.+))?)?$`)
var lookupTitlePrefix = regexp.MustCompile(`(?i)^(?:the )?song\s+(?:(?:called|named|titled)\s+)?`)
var lookupTitleSuffix = regexp.MustCompile(`(?i)\s+(?:song|please)$`)

func lyricsLookupTitle(prompt string) (string, bool) {
	if isLyricsWebURL(prompt) {
		return prompt, true
	}
	prompt = strings.TrimRight(strings.TrimSpace(prompt), ".?!")
	match := lookupLyricsRequest.FindStringSubmatch(prompt)
	if match == nil {
		return "", false
	}
	title := lookupTitlePrefix.ReplaceAllString(strings.TrimSpace(match[1]), "")
	for lookupTitleSuffix.MatchString(title) {
		title = lookupTitleSuffix.ReplaceAllString(title, "")
	}
	return strings.TrimSpace(strings.Trim(title, " \"'‘’“”")), true
}

func lyricTitleKey(title string) string {
	return strings.Join(strings.FieldsFunc(strings.ToLower(title), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r)
	}), " ")
}

func verifiedLyricTitle(title string) (lyricEdition, bool) {
	titleKey := lyricTitleKey(title)
	for _, edition := range publicLyricEditions {
		if titleKey == lyricTitleKey(edition.title) || (edition.alias != "" && titleKey == lyricTitleKey(edition.alias)) {
			return edition, true
		}
	}
	return lyricEdition{}, false
}

func (edition lyricEdition) draft(ctx context.Context, key string) (assistantDraft, error) {
	text, err := edition.fetch(ctx)
	if err != nil {
		return assistantDraft{}, err
	}
	draft := assistantDraft{
		Lyrics: text, Title: edition.title,
		Source:    edition.book + " · Wikisource",
		SourceURL: fmt.Sprintf("https://en.wikisource.org/w/index.php?oldid=%d", edition.revision),
	}
	if key != "" {
		formatted, err := assist(ctx, text, "format", key)
		if err != nil {
			draft.Note = "DeepSeek formatting was unavailable. The source text was used."
		} else {
			draft.Lyrics = formatted.Text
		}
	}
	return draft, nil
}

func (edition lyricEdition) fetch(ctx context.Context) (string, error) {
	endpoint := fmt.Sprintf("https://en.wikisource.org/w/api.php?action=parse&oldid=%d&prop=text%%7Crevid&format=json&formatversion=2", edition.revision)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", "Vuno/"+version+" (https://github.com/oneworkspacestudio/one-workspace)")
	client := http.Client{Timeout: 10 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	}}
	response, err := client.Do(req)
	if err != nil {
		return "", errors.New("could not reach Wikisource")
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return "", errors.New("Wikisource could not supply this edition. Try again later.")
	}
	var result struct {
		Parse struct {
			RevID int    `json:"revid"`
			Text  string `json:"text"`
		}
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, 256<<10)).Decode(&result); err != nil || result.Parse.RevID != edition.revision {
		return "", errors.New("Wikisource did not return the verified edition")
	}
	text, err := editionLyrics(result.Parse.Text)
	if err != nil || text == "" || fmt.Sprintf("%x", sha256.Sum256([]byte(text))) != edition.digest {
		return "", errors.New("the Wikisource transcription has changed and could not be verified")
	}
	return text, nil
}

// Scan-backed books use paragraphs with line breaks. Some standalone transcriptions
// wrap the same line-break markup in a poem block.
func editionLyrics(contents string) (string, error) {
	document, err := html.Parse(strings.NewReader(contents))
	if err != nil {
		return "", err
	}
	var stanzas []string
	for node := range document.Descendants() {
		if node.Type != html.ElementNode || node.Data != "p" {
			continue
		}
		inPoetry := false
		for parent := node.Parent; parent != nil; parent = parent.Parent {
			inPoetry = htmlHasClass(parent, "prp-pages-output") || htmlHasClass(parent, "poem")
			if inPoetry {
				break
			}
		}
		if !inPoetry {
			continue
		}
		var lines []string
		var line strings.Builder
		var readLineNodes func(*html.Node)
		readLineNodes = func(part *html.Node) {
			switch {
			case part.Type == html.TextNode:
				line.WriteString(part.Data)
			case part.Data == "br":
				lines = append(lines, strings.Join(strings.Fields(line.String()), " "))
				line.Reset()
			case part.Data == "sup" || htmlHasClass(part, "ws-noexport"):
				return
			default:
				for child := part.FirstChild; child != nil; child = child.NextSibling {
					readLineNodes(child)
				}
			}
		}
		readLineNodes(node)
		if len(lines) > 0 {
			lines = append(lines, strings.Join(strings.Fields(line.String()), " "))
			stanzas = append(stanzas, strings.TrimSpace(strings.Join(lines, "\n")))
		}
	}
	return strings.TrimSpace(strings.Join(stanzas, "\n\n")), nil
}

func htmlHasClass(node *html.Node, name string) bool {
	for _, attr := range node.Attr {
		if attr.Key == "class" {
			for class := range strings.FieldsSeq(attr.Val) {
				if class == name {
					return true
				}
			}
		}
	}
	return false
}
