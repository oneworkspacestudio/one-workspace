# Vuno shows generation in the Library

Vuno preview.7 opens the Library after accepting a generation request. The
track's cover shows progress as the server works and becomes a Play button
when the audio is saved. Failed jobs show their error in the same row. Playback
starts when the listener selects Play.

Pending rows come from the server job list, so a new browser tab sees the same
track. The generation job reserves the track identifier and the audio is saved
under that identifier on completion. The Library returns one row per track and
Studio and transport use the completed tracks. Existing library files and the
saved-track-only API view carry forward.

Go tests covered one submission and the transition from a pending row to saved
audio. An isolated browser test covered desktop submission and Library
navigation, then reopened the pending track in a mobile viewport and checked
that its artwork became a Play button on completion.
