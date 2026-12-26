"use strict";
const byId = id => document.getElementById(id);
const form = byId("compose");
const notice = byId("notice");
const player = byId("player");
let tracks = [];
let libraryItems = [];
let libraryRevision = 0;
let submitting = false;
const watchedJobs = new Set();
let playingID;
let livePreview;
let clips = [];
let context;
let playback = [];
let mixOperation = 0;
const buffers = new Map();
let session;
let managed = false;
let durationTimer;
let durationRevision = 0;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function lock(message, reconnect) {
  session = undefined;
  stopLivePreview();
  playingID = undefined;
  player.pause();
  player.removeAttribute("src");
  player.load();
  stopMix();
  buffers.clear();
  clips = [];
  tracks = [];
  libraryItems = [];
  libraryRevision++;
  for (const id of ["work","transport","tabs","engine"]) byId(id).hidden = true;
  byId("entryMessage").textContent = message;
  byId("connect").hidden = !reconnect;
  byId("sign-in").hidden = false;
  if (byId("settings").open) byId("settings").close();
}

async function boot() {
  const response = await fetch("api/bootstrap");
  if (response.ok) {
    const config = await response.json();
    managed = config.id === "mymusic";
    if (!managed || !config.oidc) throw new Error("Vuno could not read its Workspace configuration.");
    const apps = byId("apps");
    apps.href = config.workspace || "/";
    apps.hidden = false;
    byId("connect").href = "auth/login";
    const identity = await fetch("api/me");
    if (identity.status === 401) {
      lock("Continue with MyAccounts to open your library.", true);
      return;
    }
    if (!identity.ok) throw new Error("MyAccounts could not check your session.");
    session = await identity.json();
    if (session.user.role !== "owner") {
      lock("Only the Workspace owner can open Vuno.", false);
      return;
    }
    const checkSession = async () => {
      if (!session) return;
      if (Date.now() >= Date.parse(session.expires)) {
        lock("Your Vuno session expired. Reconnect with MyAccounts.", true);
        return;
      }
      try {
        const result = await fetch("api/me", {headers:{"X-Workspace-Expected-Account":session.user.id}});
        if (result.status === 401 || result.status === 409) {
          lock("Your Vuno session changed. Reconnect with MyAccounts.", true);
        }
      } catch {
        // A network interruption does not change the current sign-in.
      }
    };
    setInterval(checkSession, 30000);
    addEventListener("focus", checkSession);
  } else if (response.status !== 404) {
    throw new Error("Vuno could not start.");
  }
  for (const id of ["work","transport","engine"]) byId(id).hidden = false;
  await refresh();
}

function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}
async function fetchAPI(path, body) {
  const headers = new Headers(body?.headers);
  if (session) {
    headers.set("X-CSRF-Token", session.csrf);
    headers.set("X-Workspace-Expected-Account", session.user.id);
  }
  const response = await fetch("api/" + path, {...body, headers});
  if (managed && [401,403,409].includes(response.status)) {
    lock("Your Vuno session changed. Reconnect with MyAccounts.", true);
    throw new Error("Your MyAccounts session changed.");
  }
  return response;
}
async function api(path, body) {
  const response = await fetchAPI(path, body);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "Request failed"), {status: response.status});
  return data;
}
function post(path, data) {
  return api(path, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)});
}
async function action(button, status, work) {
  button.disabled = true;
  status.textContent = "";
  try { await work(); }
  catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
}
function navigate() {
  const page = ["home","create","library","studio"].find(id => location.hash === "#" + id) || "home";
  document.querySelectorAll(".page").forEach(section => { section.hidden = section.id !== page; });
  document.querySelectorAll("#tabs a").forEach(link => {
    if (link.hash === "#" + page) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  });
  notice.textContent = "";
  window.scrollTo(0, 0);
}

addEventListener("hashchange", navigate);
navigate();
byId("quick").onsubmit = event => {
  event.preventDefault();
  const idea = byId("idea").value.trim();
  if (!idea) return;
  form.elements.Prompt.value = idea;
  location.hash = "create";
  navigate();
  form.elements.Prompt.focus();
};
byId("engine").onclick = () => action(byId("engine"), notice, async () => {
  const settings = await api("settings");
  const engineStatus = settings.message || (settings.ready ? "Generation engine is ready." : "Generation engine is unavailable.");
  byId("connection").textContent = engineStatus + " " + settings.engine + " · DeepSeek " + (settings.assistant ? "configured" : "off");
  byId("engineSettings").reset();
  byId("engineSettings").elements.Engine.value = settings.engine;
  byId("engineStatus").textContent = "";
  byId("settings").showModal();
});
byId("engineSettings").onsubmit = event => {
  event.preventDefault();
  const settings = event.currentTarget.elements;
  const data = {Engine:settings.Engine.value};
  if (settings.ACEKey.value || settings.clearACE.checked) data.ACEKey = settings.clearACE.checked ? "" : settings.ACEKey.value;
  if (settings.DeepSeekKey.value || settings.clearDeepSeek.checked) data.DeepSeekKey = settings.clearDeepSeek.checked ? "" : settings.DeepSeekKey.value;
  action(event.submitter, byId("engineStatus"), async () => {
    await api("settings", {method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
    byId("engineSettings").reset();
    byId("settings").close();
    notice.textContent = "Engine settings saved.";
  });
};
function updateDuration() {
  const fields = form.elements;
  const hint = byId("lengthEstimate");
  const auto = fields.AutoDuration.checked;
  const lyrics = fields.Instrumental.checked ? "" : fields.Lyrics.value;
  const revision = ++durationRevision;
  const maximum = Number(fields.Seconds.max);
  clearTimeout(durationTimer);
  fields.Seconds.disabled = auto;
  fields.VocalLanguage.disabled = fields.Instrumental.checked;
  fields.Singer.disabled = fields.Instrumental.checked;
  if (!lyrics.trim()) {
    if (auto) fields.Seconds.value = fields.Seconds.defaultValue;
    hint.textContent = fields.Instrumental.checked ? "" : "Add lyrics to estimate the track length.";
    return;
  }
  durationTimer = setTimeout(async () => {
    try {
      const result = await post("duration", {Lyrics:lyrics, BPM:Number(fields.BPM.value)});
      if (revision !== durationRevision) return;
      if (auto) fields.Seconds.value = Math.min(result.seconds, maximum);
      if (!result.lines) {
        hint.textContent = "Add sung lines below your section tags.";
        return;
      }
      const detail = "Estimated " + timeLabel(result.seconds) + " at " + result.bpm + " BPM for " + result.lines + " sung lines.";
      if (result.seconds > maximum) {
        hint.textContent = detail + " Split the lyrics into shorter tracks to stay within four minutes.";
      } else if (!auto && fields.Seconds.valueAsNumber < result.seconds) {
        hint.textContent = detail + " Your selected length may cut some lines.";
      } else {
        hint.textContent = detail;
      }
    } catch {
      if (revision === durationRevision) hint.textContent = "The estimate will be calculated when you generate.";
    }
  }, 250);
}
for (const name of ["AutoDuration", "Lyrics", "BPM", "Seconds", "Instrumental"]) {
  form.elements[name].addEventListener("input", updateDuration);
}
form.onsubmit = async event => {
  event.preventDefault();
  if (byId("generate").disabled) return;
  const data = Object.fromEntries(new FormData(form));
  data.Seconds = Number(form.elements.Seconds.value);
  data.BPM = Number(data.BPM);
  data.AutoDuration = form.elements.AutoDuration.checked;
  data.Instrumental = data.Instrumental === "on";
  data.Describe = !data.Lyrics.trim();
  const status = byId("generationStatus");
  status.textContent = "Submitting your track…";
  submitting = true;
  updateGenerateButton();
  try {
    const job = await post("generate", data);
    updateLibraryItem(jobItem(job));
    if (job.position) {
      status.textContent = job.track.title + " is #" + job.position + " in the queue.";
      return;
    }
    status.textContent = "";
    byId("search").value = "";
    byId("sort").value = "new";
    location.hash = "library";
    navigate();
    byId("libraryTitle").focus();
    byId("libraryAnnouncement").textContent = job.track.title + " was added to the library.";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submitting = false;
    updateGenerateButton();
  }
};
byId("importLyrics").onchange = async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  const status = byId("generationStatus");
  try {
    const field = form.elements.Lyrics;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const encoding = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" :
      bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : "utf-8";
    const text = new TextDecoder(encoding, {fatal:true}).decode(bytes).trim();
    if (!text || text.includes("\0")) {
      throw new Error("Choose a text file containing lyrics.");
    }
    field.value = text;
    updateDuration();
    field.focus();
    status.textContent = "Lyrics imported.";
  } catch (error) {
    status.textContent = error instanceof TypeError ? "Choose a UTF-8 or UTF-16 text file." : error.message;
  } finally {
    input.value = "";
  }
};

const draftActions = [["draft", "both"], ["lyrics", "lyrics"], ["refine", "prompt"], ["formatLyrics", "format"]];
for (const [id, mode] of draftActions) {
  byId(id).onclick = async () => {
    const status = byId("generationStatus");
    const fields = form.elements;
    const formatting = mode === "format";
    const input = formatting ? fields.Lyrics : fields.Prompt;
    const draftText = input.value.trim();
    const startingLyrics = fields.Lyrics.value;
    if (!draftText) {
      status.textContent = formatting ? "Paste or import lyrics first." : "Enter an idea in Music brief first.";
      input.focus();
      return;
    }
    for (const [button] of draftActions) byId(button).disabled = true;
    try {
      status.textContent = formatting ? "Formatting lyrics…" : "Working on your request…";
      const result = await post("assist", {[formatting ? "Lyrics" : "Prompt"]: draftText, Mode: mode});
      if (formatting && input.value.trim() !== draftText) throw new Error("The lyrics changed while formatting. Format the new text again.");
      if (result.links?.length) {
        if (input.value.trim() !== draftText) throw new Error("The brief changed while searching. Run the lookup again to see results.");
        status.textContent = result.note;
        for (const match of result.links) {
          const link = document.createElement("a");
          link.href = match.url;
          if (!["https:", "http:"].includes(link.protocol)) continue;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.className = "lyrics-result";
          link.textContent = match.title;
          status.append(link);
        }
        return;
      }
      const lookup = Boolean(result.source);
      if (lookup) {
        if (input.value.trim() !== draftText || fields.Lyrics.value !== startingLyrics) {
          throw new Error("The brief or lyrics changed while looking up the song. Run the lookup again to apply it.");
        }
        fields.Prompt.value = "";
        if (!fields.Title.value.trim()) fields.Title.value = result.title;
      } else if (mode === "both" || mode === "prompt") {
        fields.Prompt.value = mode === "both" ? result.brief : result.text;
      }
      if (mode !== "prompt") {
        fields.Lyrics.value = lookup || mode === "both" ? result.lyrics : result.text;
        byId("custom").open = true;
        updateDuration();
      }
      if (lookup) {
        fields.Prompt.focus();
        status.textContent = "Lyrics from " + result.source + ". Add a music brief when you're ready.";
        if (result.note) status.append(" " + result.note);
        return;
      }
      fields[mode === "lyrics" || formatting ? "Lyrics" : "Prompt"].focus();
      status.textContent = formatting ? "Lyrics formatted." : "Draft ready.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      for (const [button] of draftActions) byId(button).disabled = false;
    }
  };
}
const audioURL = track => "audio/" + track.id + "." + track.format;
function play(track) {
  if (!track) return;
  stopLivePreview();
  stopMix();
  playingID = track.id;
  player.src = audioURL(track);
  byId("playing").textContent = track.title;
  updatePlayer();
  player.play().catch(error => {
    if (error.name !== "AbortError") notice.textContent = error.message;
  });
}

function timeLabel(seconds) {
  const time = Math.floor(Number.isFinite(seconds) ? seconds : 0);
  return Math.floor(time / 60) + ":" + String(time % 60).padStart(2, "0");
}

function updatePlayer() {
  const playButton = byId("toggle");
  const seek = byId("seek");
  if (livePreview) {
    playButton.disabled = false;
    playButton.textContent = "■";
    playButton.setAttribute("aria-label", "Stop live preview");
    seek.disabled = true;
    seek.value = 0;
    byId("elapsed").textContent = "Live";
    byId("total").textContent = "";
    return;
  }
  playButton.disabled = !tracks.length;
  playButton.textContent = player.paused ? "▶" : "Ⅱ";
  playButton.setAttribute("aria-label", player.paused ? "Play" : "Pause");
  const hasDuration = Number.isFinite(player.duration) && player.duration > 0;
  seek.max = hasDuration ? player.duration : 1;
  seek.value = hasDuration ? player.currentTime : 0;
  seek.disabled = !hasDuration;
  byId("elapsed").textContent = timeLabel(player.currentTime);
  byId("total").textContent = timeLabel(player.duration);
}

for (const event of ["durationchange", "timeupdate", "play", "pause", "ended", "emptied"]) {
  player.addEventListener(event, updatePlayer);
}
byId("toggle").onclick = () => {
  if (livePreview) {
    stopLivePreview();
    return;
  }
  if (!playingID) {
    play(tracks[0]);
    return;
  }
  if (player.paused) player.play().catch(error => { notice.textContent = error.message; });
  else player.pause();
};
function skipTrack(offset) {
  if (!tracks.length) return;
  const current = tracks.findIndex(track => track.id === playingID);
  play(tracks[current < 0 ? 0 : (current + offset + tracks.length) % tracks.length]);
}
byId("previous").onclick = () => skipTrack(-1);
byId("next").onclick = () => skipTrack(1);
byId("seek").oninput = event => { player.currentTime = Number(event.target.value); };
byId("volume").oninput = event => {
  player.volume = Number(event.target.value);
  if (livePreview) livePreview.gain.gain.value = player.volume;
};
updatePlayer();

function updatePreviewButtons() {
  for (const button of document.querySelectorAll("[data-preview-track]")) {
    const active = button.dataset.previewTrack === livePreview?.id;
    button.textContent = active ? "Stop preview" : "Listen";
    button.setAttribute("aria-pressed", String(active));
  }
}

function stopLivePreview() {
  if (!livePreview) return;
  const preview = livePreview;
  livePreview = undefined;
  preview.cancel.abort();
  for (const source of preview.sources) source.stop();
  preview.gain.disconnect();
  byId("playing").textContent = "Choose a track";
  updatePlayer();
  updatePreviewButtons();
}

async function listenLive(track) {
  if (livePreview?.id === track.id) {
    stopLivePreview();
    return;
  }
  stopLivePreview();
  stopMix();
  player.pause();
  player.removeAttribute("src");
  player.load();
  playingID = undefined;
  const audio = getContext();
  const gain = audio.createGain();
  gain.gain.value = player.volume;
  gain.connect(audio.destination);
  const preview = {id: track.id, cancel: new AbortController(), sources: new Set(), gain};
  livePreview = preview;
  byId("playing").textContent = track.title + " · Live preview";
  byId("libraryAnnouncement").textContent = "Listening while " + track.title + " generates.";
  updatePlayer();
  updatePreviewButtons();
  let cursor = 0;
  let available = track.preview.frames;
  let queuedUntil = 0;
  let failures = 0;
  try {
    await audio.resume();
    while (livePreview === preview) {
      const current = libraryItems.find(item => item.id === track.id);
      if (!current || current.error) break;
      available = Math.max(available, current.preview?.frames ?? 0);
      if (cursor >= available || queuedUntil - audio.currentTime > 4) {
        if (!current.stage && !preview.sources.size) break;
        await pause(300);
        continue;
      }
      try {
        const response = await fetchAPI("generate/" + encodeURIComponent(track.id) + "/preview?start=" + cursor,
          {signal: preview.cancel.signal});
        if (!response.ok || response.status === 204) throw new Error("Live preview audio is temporarily unavailable.");
        const bytes = new DataView(await response.arrayBuffer());
        if (livePreview !== preview) return;
        if (!bytes.byteLength || bytes.byteLength % 8) throw new Error("The live preview audio is incomplete.");
        const frames = bytes.byteLength / 8;
        const buffer = audio.createBuffer(2, frames, 48000);
        for (let channel = 0; channel < 2; channel++) {
          const data = buffer.getChannelData(channel);
          for (let frame = 0; frame < frames; frame++) data[frame] = bytes.getFloat32(frame * 8 + channel * 4, true);
        }
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.connect(gain);
        source.onended = () => {
          preview.sources.delete(source);
          source.disconnect();
        };
        const when = Math.max(queuedUntil, audio.currentTime + .03);
        source.start(when);
        preview.sources.add(source);
        queuedUntil = when + buffer.duration;
        cursor += frames;
        failures = 0;
      } catch (error) {
        if (livePreview !== preview) return;
        if (++failures >= 3) throw error;
        await pause(1000);
      }
    }
  } catch (error) {
    if (livePreview === preview) {
      stopLivePreview();
      byId("playing").textContent = error.message;
      byId("libraryAnnouncement").textContent = error.message;
    }
  } finally {
    if (livePreview === preview) stopLivePreview();
  }
}

async function reuseCreation(track, button) {
  const fields = form.elements;
  const brief = fields.Prompt.value;
  const lyrics = fields.Lyrics.value;
  await action(button, notice, async () => {
    const creation = await api("library/" + encodeURIComponent(track.id) + "/creation");
    if (byId("work").hidden) return;
    if (brief !== fields.Prompt.value || lyrics !== fields.Lyrics.value) {
      throw new Error("Your draft changed while loading the track. Select Reuse again to replace it.");
    }
    fields.Prompt.value = creation.Prompt;
    fields.Lyrics.value = creation.Lyrics || "";
    fields.Title.value = creation.Title || track.title;
    fields.Singer.value = creation.Singer || "";
    fields.VocalLanguage.value = creation.VocalLanguage || "en";
    if (!fields.VocalLanguage.value) fields.VocalLanguage.value = "en";
    fields.Instrumental.checked = Boolean(creation.Instrumental);
    fields.AutoDuration.checked = Boolean(creation.AutoDuration);
    fields.Seconds.value = creation.Seconds || fields.Seconds.defaultValue;
    fields.BPM.value = creation.BPM || "";
    byId("custom").open = Boolean(fields.Lyrics.value);
    updateDuration();
    location.hash = "create";
    navigate();
    fields.Prompt.focus();
    byId("generationStatus").textContent = "Loaded the brief and lyrics from " + track.title + ".";
  });
}

function renderTracks(id, items, emptyMessage) {
  const list = byId(id);
  const focusedPreview = list.contains(document.activeElement) && document.activeElement.dataset.previewTrack;
  list.replaceChildren();
  if (!items.length) {
    list.append(node("p", emptyMessage, "empty"));
    return;
  }
  for (const track of items) {
    const row = node("div",null,"item");
    const details = node("div",null,"item-info");
    details.append(node("strong",track.title));
    const pending = track.stage || track.error;
    const cover = node(pending ? "div" : "button", pending ? null : "▶", "cover");
    cover.style.setProperty("--hue", [...track.id].reduce((sum, char) => sum + char.charCodeAt(0) * 7, 0) % 360);
    row.append(cover, details);
    if (pending) {
      cover.setAttribute("aria-hidden", "true");
      if (track.position) cover.textContent = "…";
      else cover.append(node("span", track.error ? "!" : null, track.error ? "cover-error" : "cover-progress"));
      if (track.error) details.append(node("small","Generation failed","item-error"));
      const percent = track.preview?.percent;
      const stage = track.position ? "Queued · #" + track.position : pending;
      details.append(node("small", percent ? stage + " " + percent + "%" : stage, "item-status"));
      if (percent && !track.error) {
        const progress = node("progress", null, "item-progress");
        progress.max = 100;
        progress.value = percent;
        progress.setAttribute("aria-label", "Generation progress for " + track.title);
        details.append(progress);
      }
      if (!track.error && track.preview?.frames) {
        const active = track.id === livePreview?.id;
        const previewButton = node("button", active ? "Stop preview" : "Listen", "listen-preview");
        previewButton.type = "button";
        previewButton.dataset.previewTrack = track.id;
        previewButton.setAttribute("aria-pressed", String(active));
        previewButton.onclick = () => { void listenLive(track); };
        row.append(previewButton);
        list.append(row);
        if (focusedPreview === track.id) previewButton.focus({preventScroll:true});
        continue;
      }
      list.append(row);
      continue;
    }
    details.append(node("small",track.format.toUpperCase()+" · "+new Date(track.created).toLocaleDateString()));
    cover.type = "button";
    cover.setAttribute("aria-label","Play "+track.title);
    cover.onclick = () => play(track);
    const download = node("a","Download","download");
    download.href = audioURL(track);
    download.download = track.title + "." + track.format;
    const actions = node("div", null, "track-actions");
    if (track.hasCreation) {
      const reuse = node("button", "Reuse", "reuse-creation");
      reuse.type = "button";
      reuse.setAttribute("aria-label", "Reuse brief and lyrics from " + track.title);
      reuse.onclick = () => { void reuseCreation(track, reuse); };
      actions.append(reuse);
    }
    actions.append(download);
    row.append(actions);
    list.append(row);
    if (focusedPreview === track.id) cover.focus({preventScroll:true});
  }
}

function renderLibrary() {
  const query = byId("search").value.toLowerCase().trim();
  const visible = libraryItems.filter(track => track.title.toLowerCase().includes(query));
  const order = byId("sort").value;
  if (order === "old") visible.reverse();
  if (order === "title") visible.sort((a,b) => a.title.localeCompare(b.title));
  renderTracks("tracks", visible, query ? "No tracks match your search." : "Import audio or generate a song to start your library.");
}
byId("search").oninput = renderLibrary;
byId("sort").onchange = renderLibrary;
async function refresh() {
  const revision = ++libraryRevision;
  const items = await api("library?includeJobs=1");
  if (revision !== libraryRevision) return;
  libraryItems = items;
  renderCollection();
}

function jobItem(job) {
  return {...job.track, stage: job.stage, error: job.error, position: job.position, preview: job.preview};
}

function updateGenerateButton() {
  byId("generate").disabled = submitting;
  byId("generateLabel").textContent = libraryItems.some(item => item.stage) ? "Queue song" : "Generate song";
}

function updateLibraryItem(item) {
  libraryRevision++;
  libraryItems = [...libraryItems.filter(current => current.id !== item.id), item];
  renderCollection();
}

async function watchJob(id) {
  if (watchedJobs.has(id)) return;
  watchedJobs.add(id);
  try {
    while (!byId("work").hidden && libraryItems.some(item => item.id === id && item.stage)) {
      await pause(1500);
      const current = libraryItems.find(item => item.id === id && item.stage);
      if (!current || byId("work").hidden) return;
      try {
        const job = await api("generate/" + id);
        if (job.done || job.stage !== current.stage || job.position !== current.position || job.preview?.percent !== current.preview?.percent ||
          job.preview?.frames !== current.preview?.frames) updateLibraryItem(jobItem(job));
        if (job.done) {
          byId("libraryAnnouncement").textContent = job.track.title + (job.error ? " failed to generate." : " is ready to play.");
          return;
        }
      } catch (error) {
        if (error.status === 404) {
          // A server restart may have saved the track before dropping its job state.
          try {
            await refresh();
          } catch {
            continue;
          }
          if (!libraryItems.some(item => item.id === id) && !byId("work").hidden) {
            updateLibraryItem({...current, stage: "", error: "Generation was interrupted before the track was saved."});
          }
          return;
        }
      }
    }
  } finally {
    watchedJobs.delete(id);
  }
}

function renderCollection() {
  libraryItems.sort((a,b) => Date.parse(b.created) - Date.parse(a.created));
  tracks = libraryItems.filter(item => !item.stage && !item.error);
  renderLibrary();
  renderTracks("homeTracks", libraryItems.slice(0,3), "Your imported and generated tracks will appear here.");
  renderTracks("createTracks", libraryItems.slice(0,8), "Songs you generate will appear here. You can also import audio from Library.");
  byId("toggle").disabled = !livePreview && !tracks.length;
  for (const id of ["previous", "next"]) byId(id).disabled = !tracks.length;
  const picker = byId("source");
  const previous = picker.value;
  picker.replaceChildren(...tracks.map(track => {
    const option = node("option",track.title);
    option.value = track.id;
    return option;
  }));
  if (tracks.some(track => track.id === previous)) picker.value = previous;
  byId("add").disabled = !tracks.length;
  updateGenerateButton();
  for (const item of libraryItems) if (item.stage) void watchJob(item.id);
}
byId("import").onchange = () => action(byId("import"),notice,async () => {
  const input = byId("import");
  const file = input.files[0];
  if (!file) return;
  const dot = file.name.lastIndexOf(".");
  const title = file.name.slice(0,dot);
  try {
    await api("import",{method:"POST",headers:{"X-Audio-Name":encodeURIComponent(title)+"|"+file.name.slice(dot+1).toLowerCase()},body:file});
    await refresh();
    notice.textContent = "Audio imported.";
  } finally { input.value = ""; }
});
function getContext() {
  context ??= new AudioContext();
  return context;
}
async function decode(track) {
  if (!buffers.has(track.id)) {
    buffers.set(track.id,(async () => {
      const response = await fetch(audioURL(track));
      if (!response.ok) throw new Error("Could not open " + track.title);
      return getContext().decodeAudioData(await response.arrayBuffer());
    })().catch(error => { buffers.delete(track.id); throw error; }));
  }
  return buffers.get(track.id);
}
function drawWaveform(canvas, buffer) {
  const data = buffer.getChannelData(0);
  const ink = canvas.getContext("2d");
  ink.fillStyle = "#ff9b88";
  const count = canvas.width / 3;
  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * data.length / count);
    const end = Math.floor((i + 1) * data.length / count);
    let peak = 0;
    for (let position = start; position < end; position += Math.max(1, Math.floor((end - start) / 64))) {
      peak = Math.max(peak, Math.abs(data[position]));
    }
    const height = Math.max(1, peak * canvas.height * .85);
    ink.fillRect(i * 3, (canvas.height - height) / 2 + 4, 2, height);
  }
}

function renderTimeline() {
  const length = Math.max(10,...clips.map(clip => clip.start + clip.buffer.duration));
  byId("ruler").replaceChildren(...[0,.25,.5,.75,1].map(point => node("span",(length * point).toFixed(1)+"s")));
  const lanes = byId("lanes");
  lanes.replaceChildren(...clips.map(clip => {
    const lane = node("div");
    const bar = node("div",null,"bar");
    bar.style.left = (clip.start / length * 100) + "%";
    bar.style.width = (clip.buffer.duration / length * 100) + "%";
    const wave = node("canvas");
    wave.width = 240;
    wave.height = 72;
    wave.setAttribute("aria-hidden", "true");
    drawWaveform(wave, clip.buffer);
    bar.append(wave, node("span", clip.track.title));
    lane.append(bar);
    return lane;
  }));
  if (!clips.length) {
    const empty = node("div",null,"studio-empty");
    empty.append(node("p","Add a library track to arrange it here."));
    lanes.append(empty);
  }
}
function renderClips() {
  const list = byId("clips");
  list.replaceChildren();
  for (const id of ["preview","stop","export"]) byId(id).disabled = !clips.length;
  for (const clip of clips) {
    const row = node("div",null,"clip");
    row.append(node("strong",clip.track.title));
    for (const [field,label,max,step] of [["start","Start (s)",600,.1],["gain","Level (%)",150,1]]) {
      const wrapper = node("label",label);
      const input = node("input");
      Object.assign(input,{type:"number", min:0, max, step, value:clip[field]});
      input.onchange = () => {
        clip[field] = Math.min(max,Math.max(0,Number(input.value)||0));
        input.value = clip[field];
        renderTimeline();
      };
      wrapper.append(input);
      row.append(wrapper);
    }
    const remove = node("button","Remove");
    remove.onclick = () => { clips = clips.filter(other => other !== clip); renderClips(); };
    row.append(remove);
    list.append(row);
  }
  renderTimeline();
}
byId("add").onclick = () => action(byId("add"),notice,async () => {
  if (clips.length >= 16) throw new Error("An arrangement can hold up to 16 clips.");
  const track = tracks.find(item => item.id === byId("source").value);
  if (track) clips.push({track,buffer:await decode(track),start:0,gain:100});
  renderClips();
});
function stopMix() {
  mixOperation++;
  for (const source of playback) source.stop();
  playback = [];
}
function schedule(target, items, when) {
  return items.map(clip => {
    const source = target.createBufferSource();
    const level = target.createGain();
    source.buffer = clip.buffer;
    level.gain.value = clip.gain / 100;
    source.connect(level).connect(target.destination);
    source.start(when + clip.start);
    source.onended = () => { source.disconnect(); level.disconnect(); };
    return source;
  });
}
byId("preview").onclick = () => action(byId("preview"),notice,async () => {
  if (!clips.length) throw new Error("Add a clip first.");
  stopLivePreview();
  stopMix();
  player.pause();
  const attempt = mixOperation;
  const audio = getContext();
  await audio.resume();
  if (attempt === mixOperation) playback = schedule(audio, clips, audio.currentTime + .05);
});
byId("stop").onclick = stopMix;
player.addEventListener("play",stopMix);
function wav(buffer) {
  const size = buffer.length * 4;
  const bytes = new DataView(new ArrayBuffer(44 + size));
  function tag(offset,text) { for (let i=0;i<text.length;i++) bytes.setUint8(offset+i,text.charCodeAt(i)); }
  tag(0,"RIFF"); bytes.setUint32(4,36+size,true); tag(8,"WAVE"); tag(12,"fmt ");
  bytes.setUint32(16,16,true); bytes.setUint16(20,1,true); bytes.setUint16(22,2,true);
  bytes.setUint32(24,buffer.sampleRate,true); bytes.setUint32(28,buffer.sampleRate*4,true);
  bytes.setUint16(32,4,true); bytes.setUint16(34,16,true); tag(36,"data"); bytes.setUint32(40,size,true);
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  for (let i=0;i<buffer.length;i++) {
    bytes.setInt16(44+i*4,Math.max(-1,Math.min(1,left[i]))*32767,true);
    bytes.setInt16(46+i*4,Math.max(-1,Math.min(1,right[i]))*32767,true);
  }
  return new Blob([bytes],{type:"audio/wav"});
}
byId("export").onclick = () => action(byId("export"),notice,async () => {
  if (!clips.length) throw new Error("Add a clip first.");
  const duration = Math.max(...clips.map(clip => clip.start+clip.buffer.duration));
  if (duration>600) throw new Error("WAV exports can run up to 10 minutes.");
  const offline = new OfflineAudioContext(2,Math.ceil(duration*44100),44100);
  schedule(offline,clips,0);
  notice.textContent = "Rendering WAV…";
  const url = URL.createObjectURL(wav(await offline.startRendering()));
  const link = node("a");
  link.href = url;
  link.download = "Vuno arrangement.wav";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),30000);
  notice.textContent = "WAV rendered.";
});
renderClips();
boot().catch(error => lock(error.message, managed));
