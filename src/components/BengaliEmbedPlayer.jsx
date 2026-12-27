import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react'

const YOUTUBE_API_URL = 'https://www.youtube.com/iframe_api'
let youtubeApiPromise

function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (youtubeApiPromise) return youtubeApiPromise

  youtubeApiPromise = new Promise((resolve, reject) => {
    const previousCallback = window.onYouTubeIframeAPIReady
    let timeoutId
    let script = document.querySelector(`script[src="${YOUTUBE_API_URL}"]`)
    let settled = false

    const restoreCallback = () => {
      if (window.onYouTubeIframeAPIReady === finish) {
        window.onYouTubeIframeAPIReady = previousCallback
      }
    }

    const fail = error => {
      if (settled) return
      settled = true
      window.clearTimeout(timeoutId)
      restoreCallback()
      if (!window.YT?.Player) script?.remove()
      youtubeApiPromise = null
      reject(error)
    }

    const finish = () => {
      if (settled) return
      if (!window.YT?.Player) {
        fail(new Error('The YouTube IFrame API loaded without exposing its player.'))
        return
      }
      settled = true
      window.clearTimeout(timeoutId)
      restoreCallback()
      resolve(window.YT)
      if (typeof previousCallback === 'function' && previousCallback !== finish) previousCallback()
    }

    window.onYouTubeIframeAPIReady = finish
    timeoutId = window.setTimeout(
      () => fail(new Error('The YouTube IFrame API did not become ready within 15 seconds.')),
      15000,
    )

    if (!script) {
      script = document.createElement('script')
      script.src = YOUTUBE_API_URL
      script.async = true
    }
    script.addEventListener('load', () => {
      if (window.YT?.Player) finish()
    }, { once: true })
    script.addEventListener('error', () => {
      fail(new Error('The YouTube IFrame API script could not be loaded. Check your connection and content blockers.'))
    }, { once: true })
    if (!script.parentNode) {
      document.head.appendChild(script)
    }
    if (window.YT?.Player) finish()
  })

  return youtubeApiPromise
}

const BengaliEmbedPlayer = forwardRef(function BengaliEmbedPlayer({
  videoId,
  startSeconds = 0,
  volume,
  muted,
  onStatusChange,
  onProgress,
  onEnded,
  onError,
}, ref) {
  const playerRef = useRef(null)
  const playerContainerRef = useRef(null)
  const playerReadyRef = useRef(false)
  const readyTimeoutRef = useRef(null)
  const progressIntervalRef = useRef(null)
  const playTimeoutRef = useRef(null)
  const userPlayRef = useRef(false)
  const callbacksRef = useRef({ onStatusChange, onProgress, onEnded, onError })
  const settingsRef = useRef({ volume, muted })

  callbacksRef.current = { onStatusChange, onProgress, onEnded, onError }
  settingsRef.current = { volume, muted }

  const reportPlaybackError = useCallback((message, code = null) => {
    userPlayRef.current = false
    window.clearTimeout(readyTimeoutRef.current)
    window.clearTimeout(playTimeoutRef.current)
    window.clearInterval(progressIntervalRef.current)
    readyTimeoutRef.current = null
    progressIntervalRef.current = null
    callbacksRef.current.onStatusChange('error')
    callbacksRef.current.onError({ code, message })
  }, [])

  const reportProgress = useCallback((player) => {
    try {
      const currentTime = player.getCurrentTime?.()
      const duration = player.getDuration?.()
      if (Number.isFinite(currentTime) && Number.isFinite(duration) && duration > 0) {
        callbacksRef.current.onProgress({ currentTime, duration })
      }
      return true
    } catch (error) {
      reportPlaybackError(`Could not read the YouTube playback position: ${error instanceof Error ? error.message : String(error)}`)
      return false
    }
  }, [reportPlaybackError])

  const startProgressPolling = useCallback((player) => {
    if (progressIntervalRef.current !== null) return
    progressIntervalRef.current = window.setInterval(() => {
      if (playerReadyRef.current) reportProgress(player)
    }, 500)
  }, [reportProgress])

  const schedulePlaybackTimeout = useCallback((player) => {
    window.clearTimeout(playTimeoutRef.current)
    playTimeoutRef.current = window.setTimeout(() => {
      let state
      try {
        state = player.getPlayerState?.()
      } catch (error) {
        reportPlaybackError(`Could not read the YouTube player state: ${error instanceof Error ? error.message : String(error)}`)
        return
      }
      const message = state === window.YT?.PlayerState?.BUFFERING
        ? 'YouTube remained in BUFFERING and did not confirm playback within 15 seconds.'
        : `No PLAYING state event was received within 15 seconds after Play (player state: ${state}).`
      reportPlaybackError(message)
    }, 15000)
  }, [reportPlaybackError])

  const playVideo = useCallback(() => {
    const player = playerRef.current
    if (!playerReadyRef.current || !player?.playVideo) return false
    userPlayRef.current = true
    callbacksRef.current.onStatusChange('loading')
    try {
      schedulePlaybackTimeout(player)
      startProgressPolling(player)
      player.playVideo()
      return true
    } catch (error) {
      reportPlaybackError(`YouTube could not start playback: ${error instanceof Error ? error.message : String(error)}`)
      return false
    }
  }, [reportPlaybackError, schedulePlaybackTimeout, startProgressPolling])

  useImperativeHandle(ref, () => ({
    playVideo,
    pauseVideo: () => {
      userPlayRef.current = false
      window.clearTimeout(playTimeoutRef.current)
      if (playerReadyRef.current) playerRef.current?.pauseVideo()
    },
    seekTo: (time) => {
      if (playerReadyRef.current) playerRef.current?.seekTo(time, true)
    },
    setVolume: (nextVolume) => {
      if (playerReadyRef.current) playerRef.current?.setVolume(nextVolume)
    },
    mute: () => {
      if (playerReadyRef.current) playerRef.current?.mute()
    },
    unMute: () => {
      if (playerReadyRef.current) playerRef.current?.unMute()
    },
  }), [playVideo])

  useEffect(() => {
    let disposed = false
    const playerContainer = playerContainerRef.current
    const target = document.createElement('div')
    target.id = 'vybe-bengali-video'
    playerContainer.appendChild(target)
    playerReadyRef.current = false
    userPlayRef.current = false

    callbacksRef.current.onStatusChange('loading')
    loadYouTubeApi()
      .then(YT => {
        if (disposed) return
        readyTimeoutRef.current = window.setTimeout(() => {
          if (!disposed && !playerReadyRef.current) {
            reportPlaybackError('The YouTube IFrame API did not send onReady within 15 seconds.')
          }
        }, 15000)
        playerRef.current = new YT.Player(target.id, {
          width: 640,
          height: 360,
          videoId,
          playerVars: {
            start: Math.max(0, Math.floor(Number(startSeconds) || 0)),
            autoplay: 0,
            controls: 0,
            enablejsapi: 1,
            origin: window.location.origin,
            playsinline: 1,
            rel: 0,
          },
          events: {
            onReady: event => {
              if (disposed) return
              playerReadyRef.current = true
              window.clearTimeout(readyTimeoutRef.current)
              readyTimeoutRef.current = null
              try {
                if (Number(startSeconds) > 0) event.target.seekTo(Number(startSeconds), true)
                event.target.setVolume(settingsRef.current.volume)
                if (settingsRef.current.muted || settingsRef.current.volume === 0) event.target.mute()
                if (!reportProgress(event.target)) return
                callbacksRef.current.onStatusChange('ready')
                startProgressPolling(event.target)
              } catch (error) {
                reportPlaybackError(`The YouTube player became ready but could not be configured: ${error instanceof Error ? error.message : String(error)}`)
              }
            },
            onStateChange: event => {
              if (disposed || !playerReadyRef.current) return
              const { PlayerState } = YT
              if (!reportProgress(event.target)) return
              if (event.data === PlayerState.PLAYING) {
                userPlayRef.current = false
                window.clearTimeout(playTimeoutRef.current)
                callbacksRef.current.onStatusChange('playing')
              } else if (event.data === PlayerState.PAUSED) {
                userPlayRef.current = false
                window.clearTimeout(playTimeoutRef.current)
                callbacksRef.current.onStatusChange('paused')
              } else if (event.data === PlayerState.BUFFERING) {
                callbacksRef.current.onStatusChange('loading')
                schedulePlaybackTimeout(event.target)
              } else if (event.data === PlayerState.UNSTARTED && userPlayRef.current) {
                callbacksRef.current.onStatusChange('loading')
              } else if (event.data === PlayerState.ENDED) {
                userPlayRef.current = false
                window.clearTimeout(playTimeoutRef.current)
                callbacksRef.current.onStatusChange('ended')
                callbacksRef.current.onEnded()
              }
            },
            onError: event => {
              if (disposed) return
              const messages = {
                2: 'YouTube rejected the video ID or player parameters.',
                5: 'The browser could not decode the YouTube stream.',
                100: 'The video is unavailable, private, or removed.',
                101: 'The video owner does not allow playback in embedded players.',
                150: 'The video owner does not allow playback in embedded players.',
                153: 'YouTube could not verify the embedding page origin or referrer.',
              }
              const code = Number.isInteger(event.data) ? event.data : null
              const message = messages[code] || 'The YouTube IFrame Player API reported an unrecognized playback error.'
              console.error(`YouTube embedded playback failed (${code ?? 'unknown'}): ${message}`)
              reportPlaybackError(message, code)
            },
            onAutoplayBlocked: () => {
              if (disposed) return
              reportPlaybackError('The browser blocked playback. Press Play directly in VYBE and allow media for this site.')
            },
          },
        })
      })
      .catch(error => {
        if (!disposed) {
          const message = error instanceof Error ? error.message : String(error)
          reportPlaybackError(message)
        }
      })

    return () => {
      disposed = true
      playerReadyRef.current = false
      userPlayRef.current = false
      window.clearInterval(progressIntervalRef.current)
      window.clearTimeout(readyTimeoutRef.current)
      window.clearTimeout(playTimeoutRef.current)
      progressIntervalRef.current = null
      readyTimeoutRef.current = null
      playerRef.current?.destroy()
      playerRef.current = null
      playerContainer.replaceChildren()
    }
  }, [playVideo, reportPlaybackError, reportProgress, schedulePlaybackTimeout, startProgressPolling, startSeconds, videoId])

  useEffect(() => {
    const player = playerRef.current
    if (!playerReadyRef.current || !player?.setVolume) return
    player.setVolume(volume)
    if (muted || volume === 0) player.mute()
    else player.unMute()
  }, [muted, volume])

  return <div ref={playerContainerRef} className="bengali-video-frame" />
})

export default BengaliEmbedPlayer
