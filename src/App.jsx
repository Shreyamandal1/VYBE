import { useRef, useState, useEffect } from 'react'
import { MediaSession } from '@capgo/capacitor-media-session'
import { NativeAudio } from '@capgo/capacitor-native-audio'
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory } from '@capacitor/filesystem'
import {
  Home, Search, Library, Plus, Heart, Play, Pause,
  SkipBack, SkipForward, Volume2, Music2, Compass,
  ListMusic, X, Download, Check, LoaderCircle, Trash2, WifiOff,
  VolumeX, Shuffle, Repeat, Repeat1, Maximize2, ChevronDown
} from 'lucide-react'
import './App.css'
import Auth from './components/Auth'
import { saveOfflineTrack, getOfflineTracks, removeOfflineTrack } from './utils/offlineStorage'
import BengaliEmbedPlayer from './components/BengaliEmbedPlayer'
import musicLibrary from './data/musicLibrary.json'
import bengaliMusicCatalog from './data/bengaliMusicCatalog.json'

const demoTracks = [
  { id: 1, title: 'Dreams', artist: 'VYBE Radio', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', color: 'mix-purple', icon: '🎧' },
  { id: 2, title: 'Chill Nights', artist: 'VYBE Radio', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3', color: 'mix-blue', icon: '🌙' },
  { id: 3, title: 'Energy', artist: 'VYBE Radio', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3', color: 'mix-orange', icon: '⚡' },
  { id: 4, title: 'Midnight Drive', artist: 'VYBE Radio', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3', color: 'mix-pink', icon: '🌃' },
]
const tracks = [...demoTracks, ...musicLibrary]
const allTrackRecords = [...tracks, ...bengaliMusicCatalog]
const libraryCategories = ['Hindi', 'Bengali', 'English']
const bengaliPlayerStatusLabels = {
  loading: 'Loading',
  ready: 'Ready',
  playing: 'Playing',
  paused: 'Paused',
  ended: 'Ended',
  error: 'Error',
}
const bengaliArtists = [
  'Shreya Ghoshal',
  'Anupam Roy',
  'Arijit Singh',
  'Asha Bhosle',
  'Kishore Kumar',
  'Mohammed Rafi',
  'Hemanta Mukherjee',
  'Manna Dey',
  'Lata Mangeshkar',
  'Sandhya Mukherjee',
  'Nachiketa Chakraborty',
  'Rupankar Bagchi',
  'Zubeen Garg',
]

function formatTime(time) {
  if (!Number.isFinite(time)) return '0:00'
  return `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`
}

function findBengaliTrackById(trackId) {
  if (trackId === null || trackId === undefined) return null
  return bengaliMusicCatalog.find(track => String(track.id) === String(trackId)) || null
}

function formatDownloadDate(timestamp) {
  if (!Number.isFinite(timestamp)) return 'Date unavailable'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(timestamp))
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function shuffleIds(ids) {
  const shuffled = [...ids]
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]]
  }
  return shuffled
}

function App() {
  const [authData, setAuthData] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('vybe_auth') || 'null')
    } catch {
      return null
    }
  })
  const audioRef = useRef(null)
  const mediaActionHandlersRef = useRef({})
  const nativeActiveAssetIdRef = useRef(null)
  const nativeConfiguredRef = useRef(false)
  const nativeListenersRef = useRef([])
  const nativePlaybackRequestRef = useRef(0)
  const activeObjectUrlRef = useRef(null)
  const shuffleQueueRef = useRef(null)
  const onlineQueueRef = useRef(null)
  const bengaliQueueRef = useRef(null)
  const bengaliEmbedPlayerRef = useRef(null)
  const lastVolumeRef = useRef(70)
  const downloadingIdsRef = useRef(new Set())
  const downloadedIdsRef = useRef(new Set())
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(null)
  const [offlineCurrentId, setOfflineCurrentId] = useState(null)
  const [bengaliCurrentId, setBengaliCurrentId] = useState(null)
  const [active, setActive] = useState('Home')
  const [likedTrackIds, setLikedTrackIds] = useState(() => {
    try {
      const savedIds = JSON.parse(localStorage.getItem('vybe_liked_tracks') || '[]')
      return new Set(savedIds.filter(id => Number.isInteger(id)))
    } catch {
      return new Set()
    }
  })
  const [progress, setProgress] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(70)
  const [muted, setMuted] = useState(false)
  const [shuffle, setShuffle] = useState(false)
  const [repeatMode, setRepeatMode] = useState('off')
  const [playerLoading, setPlayerLoading] = useState(false)
  const [playbackError, setPlaybackError] = useState('')
  const [bengaliPlayerStatus, setBengaliPlayerStatus] = useState('paused')
  const [bengaliPlayerGeneration, setBengaliPlayerGeneration] = useState(0)
  const [expandedPlayer, setExpandedPlayer] = useState(false)
  const [query, setQuery] = useState('')
  const [artistFilter, setArtistFilter] = useState('All artists')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [newName, setNewName] = useState('')
  const [playlists, setPlaylists] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('vybe_playlists')) || []
    } catch {
      return []
    }
  })

  const [offlineTracks, setOfflineTracks] = useState([])
  const [downloadedTrackIds, setDownloadedTrackIds] = useState(() => new Set())
  const [offlineReady, setOfflineReady] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState({})
  const [removingTrackId, setRemovingTrackId] = useState(null)
  const [downloadMessage, setDownloadMessage] = useState('')
  const [offlineLoadError, setOfflineLoadError] = useState('')

  useEffect(() => {
    getOfflineTracks()
      .then(savedTracks => {
        const sortedTracks = savedTracks.sort((a, b) => b.downloadedAt - a.downloadedAt)
        downloadedIdsRef.current = new Set(sortedTracks.map(track => track.id))
        setDownloadedTrackIds(downloadedIdsRef.current)
        setOfflineTracks(sortedTracks)
        setOfflineLoadError('')
      })
      .catch(error => {
        console.error('Could not load offline songs:', error)
        setOfflineLoadError('Your offline songs could not be loaded. Try refreshing the page.')
      })
      .finally(() => setOfflineReady(true))

    return () => {
      if (activeObjectUrlRef.current) URL.revokeObjectURL(activeObjectUrlRef.current)
    }
  }, [])

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
      return undefined
    }

    let cancelled = false
    const listeners = []

    const initializeNativeAudio = async () => {
      try {
        await NativeAudio.configure({
          focus: true,
          background: true,
      backgroundPlayback: true,
          showNotification: true,
          progressInterval: 1,
          seekBackwardSeconds: 15,
          seekForwardSeconds: 30,
        })

        if (cancelled) return
        nativeConfiguredRef.current = true

        listeners.push(await NativeAudio.addListener('playbackState', event => {
          if (event.assetId !== nativeActiveAssetIdRef.current) return
          setPlaying(event.isPlaying)
          setPlayerLoading(false)
          if (Number.isFinite(event.currentTime)) setProgress(event.currentTime)
          if (Number.isFinite(event.duration) && event.duration > 0) {
            setDuration(event.duration)
          }
        }))

        listeners.push(await NativeAudio.addListener('currentTime', event => {
          if (event.assetId !== nativeActiveAssetIdRef.current) return
          if (Number.isFinite(event.currentTime)) setProgress(event.currentTime)
        }))

        listeners.push(await NativeAudio.addListener('progress', event => {
          if (event.assetId !== nativeActiveAssetIdRef.current) return
          if (Number.isFinite(event.position)) setProgress(event.position)
          if (Number.isFinite(event.duration) && event.duration > 0) {
            setDuration(event.duration)
          }
        }))

        listeners.push(await NativeAudio.addListener('complete', event => {
          if (event.assetId !== nativeActiveAssetIdRef.current) return
          nativeActiveAssetIdRef.current = null
          setPlaying(false)
          setPlayerLoading(false)
          mediaActionHandlersRef.current.changeTrack?.(1, true)
        }))

        nativeListenersRef.current = listeners
        console.log('VYBE NativeAudio initialized for Android.')
      } catch (error) {
        console.error('VYBE NativeAudio initialization failed:', error)
        nativeConfiguredRef.current = false
      }
    }

    initializeNativeAudio()

    return () => {
      cancelled = true
      nativeListenersRef.current = []
      listeners.forEach(listener => listener.remove().catch(() => {}))
    }
  }, [])

  useEffect(() => {
    localStorage.setItem('vybe_playlists', JSON.stringify(playlists))
  }, [playlists])

  useEffect(() => {
    localStorage.setItem('vybe_liked_tracks', JSON.stringify([...likedTrackIds]))
  }, [likedTrackIds])

  useEffect(() => {
    if (!expandedPlayer) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setExpandedPlayer(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [expandedPlayer])

  const makeShuffleQueue = (source, currentTrackId = null, sourceTracks = null) => {
    const collection = sourceTracks || (source === 'offline' ? offlineTracks : tracks)
    const remainingIds = shuffleIds(collection
      .map(track => track.id)
      .filter(id => id !== currentTrackId))
    const ids = currentTrackId === null ? remainingIds : [currentTrackId, ...remainingIds]
    return { source, ids, position: currentTrackId === null ? -1 : 0 }
  }

  const reportPlaybackError = (error) => {
    if (error?.name === 'AbortError') return
    console.error('Audio playback failed:', error)
    setPlayerLoading(false)
    setPlaying(false)
    setPlaybackError(error?.message || 'This track could not be played. Try another song.')
  }

  const startAudio = (audio) => {
    setPlayerLoading(true)
    setPlaybackError('')
    audio.play()
      .then(() => {
        setPlaying(true)
        setPlayerLoading(false)
      })
      .catch(reportPlaybackError)
  }

  const playBengaliTrack = async (track, collection = bengaliMusicCatalog, preserveQueue = false) => {
    if (!track) return

    const nativeRequestId = ++nativePlaybackRequestRef.current
    const previousNativeAssetId = nativeActiveAssetIdRef.current
    if (previousNativeAssetId) {
      nativeActiveAssetIdRef.current = null
      try {
        await NativeAudio.stop({ assetId: previousNativeAssetId })
      } catch {}
      try {
        await NativeAudio.unload({ assetId: previousNativeAssetId })
      } catch {}
    }
    if (nativeRequestId !== nativePlaybackRequestRef.current) return

    const selectedTrack = findBengaliTrackById(track.id) || track
    if (bengaliCurrentId === selectedTrack.id) {
      if (!selectedTrack.youtubeVideoId) {
        setBengaliPlayerStatus('error')
        setPlayerLoading(false)
        setPlaybackError('In-app playback unavailable: this song has no verified YouTube video ID.')
      } else if (playbackError) {
        setPlaybackError('')
        setPlayerLoading(true)
        setPlaying(false)
        setBengaliPlayerStatus('loading')
        if (!bengaliEmbedPlayerRef.current?.playVideo()) {
          setBengaliPlayerGeneration(generation => generation + 1)
        }
      } else {
        bengaliEmbedPlayerRef.current?.playVideo()
      }
      return
    }

    const audio = audioRef.current
    audio?.pause()
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current)
      activeObjectUrlRef.current = null
    }

    if (!preserveQueue) {
      const sourceIds = collection.map(item => item.id)
      const ids = shuffle
        ? [selectedTrack.id, ...shuffleIds(sourceIds.filter(id => String(id) !== String(selectedTrack.id)))]
        : sourceIds
      bengaliQueueRef.current = { sourceIds, ids, position: ids.findIndex(id => String(id) === String(selectedTrack.id)) }
    }

    setCurrent(null)
    setOfflineCurrentId(null)
    setBengaliCurrentId(selectedTrack.id)
    setPlaying(false)
    setProgress(0)
    setDuration(0)
    setPlayerLoading(Boolean(selectedTrack.youtubeVideoId))
    setBengaliPlayerStatus(selectedTrack.youtubeVideoId ? 'loading' : 'error')
    setPlaybackError(selectedTrack.youtubeVideoId ? '' : 'In-app playback unavailable: this song has no verified YouTube video ID.')
  }

  const playNativeOnlineTrack = async (track) => {
    const requestId = ++nativePlaybackRequestRef.current
    const assetId = `vybe-${track.id}`

    try {
      if (!nativeConfiguredRef.current) {
        throw new Error('Native audio is not initialized yet. Please try again.')
      }

      const previousAssetId = nativeActiveAssetIdRef.current
      if (previousAssetId) {
        nativeActiveAssetIdRef.current = null
        try {
          await NativeAudio.stop({ assetId: previousAssetId })
        } catch {}
        try {
          await NativeAudio.unload({ assetId: previousAssetId })
        } catch {}
      }

      if (requestId !== nativePlaybackRequestRef.current) return

      const source = track.url
      const isRemote = /^https?:\/\//i.test(source)
      const assetPath = isRemote
        ? source
        : source.replace(/^\/+/, '').replace(/^public\//, '')

      await NativeAudio.preload({
        assetId,
        assetPath,
        isUrl: isRemote,
        volume: muted ? 0.1 : Math.max(0.1, volume / 100),
        notificationMetadata: {
          title: track.title || 'VYBE',
          artist: track.artist || 'Unknown artist',
          album: track.album || 'VYBE',
        },
      })

      if (requestId !== nativePlaybackRequestRef.current) {
        await NativeAudio.unload({ assetId }).catch(() => {})
        return
      }

      nativeActiveAssetIdRef.current = assetId
      await NativeAudio.play({ assetId })

      if (requestId !== nativePlaybackRequestRef.current) return

      setPlaying(true)
      setPlayerLoading(false)
      setPlaybackError('')
    } catch (error) {
      if (requestId !== nativePlaybackRequestRef.current) return
      nativeActiveAssetIdRef.current = null
      setPlaying(false)
      setPlayerLoading(false)
      setPlaybackError(`Native playback failed: ${error?.message || error}`)
      console.error('VYBE native playback error:', error)
    }
  }

  const playTrack = (index, preserveShuffleQueue = false) => {
    const audio = audioRef.current
    if (!audio) return
    const track = tracks[index]
    if (!track) return

    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      bengaliEmbedPlayerRef.current?.pauseVideo()
      setBengaliCurrentId(null)
      bengaliQueueRef.current = null
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current)
        activeObjectUrlRef.current = null
      }
      if (!preserveShuffleQueue) onlineQueueRef.current = null
      if (shuffle && !preserveShuffleQueue) {
        shuffleQueueRef.current = makeShuffleQueue('online', track.id)
      }
      setOfflineCurrentId(null)
      setCurrent(index)
      setProgress(0)
      setDuration(0)
      setPlayerLoading(true)
      setPlaybackError('')
      audio.pause()
      playNativeOnlineTrack(track)
      return
    }
    bengaliEmbedPlayerRef.current?.pauseVideo()
    setBengaliCurrentId(null)
    bengaliQueueRef.current = null
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current)
      activeObjectUrlRef.current = null
    }
    if (!preserveShuffleQueue) onlineQueueRef.current = null
    if (shuffle && !preserveShuffleQueue) {
      shuffleQueueRef.current = makeShuffleQueue('online', tracks[index].id)
    }
    setOfflineCurrentId(null)
    setCurrent(index)
    setProgress(0)
    setDuration(0)
    setPlayerLoading(true)
    setPlaybackError('')
    audio.pause()
    audio.src = tracks[index].url
    audio.load()
    audio.volume = volume / 100
    audio.muted = muted
    startAudio(audio)
  }

  const playTrackById = (trackId, preserveShuffleQueue = false) => {
    const index = tracks.findIndex(track => track.id === trackId)
    if (index !== -1) playTrack(index, preserveShuffleQueue)
    else {
      const bengaliTrack = findBengaliTrackById(trackId)
      if (bengaliTrack) playBengaliTrack(bengaliTrack)
    }
  }

  const playCollection = (collection, shuffleCollection = false) => {
    if (collection.length === 0) return
    const ids = collection.map(track => track.id)
    onlineQueueRef.current = ids
    if (shuffleCollection) {
      setShuffle(true)
      const queue = makeShuffleQueue('online', null, collection)
      queue.position = 0
      shuffleQueueRef.current = queue
      playTrackById(queue.ids[0], true)
    } else {
      setShuffle(false)
      shuffleQueueRef.current = null
      playTrackById(ids[0], true)
    }
  }

  const playOfflineTrack = async (track, preserveShuffleQueue = false) => {
    const audio = audioRef.current
    if (!audio) return

    bengaliEmbedPlayerRef.current?.pauseVideo()
    setBengaliCurrentId(null)
    bengaliQueueRef.current = null

    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current)
      activeObjectUrlRef.current = null
    }

    if (shuffle && !preserveShuffleQueue) {
      shuffleQueueRef.current = makeShuffleQueue('offline', track.id)
    }

    setCurrent(null)
    setOfflineCurrentId(track.id)
    setProgress(0)
    setDuration(0)
    setPlayerLoading(true)
    setPlaying(false)
    setPlaybackError('')
    audio.pause()

    if (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android'
    ) {
      const requestId = ++nativePlaybackRequestRef.current
      const assetId = `vybe-offline-${String(track.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`

      try {
        if (!nativeConfiguredRef.current) {
          throw new Error('Native audio is not initialized yet. Please try again.')
        }

        const previousAssetId = nativeActiveAssetIdRef.current
        if (previousAssetId) {
          nativeActiveAssetIdRef.current = null
          try {
            await NativeAudio.stop({ assetId: previousAssetId })
          } catch {}
          try {
            await NativeAudio.unload({ assetId: previousAssetId })
          } catch {}
        }

        if (requestId !== nativePlaybackRequestRef.current) return

        if (!track.audioBlob || !track.audioBlob.size) {
          throw new Error('Downloaded audio file is missing or empty.')
        }

        const mime = track.audioBlob.type || 'audio/mpeg'
        const extension = mime.includes('wav') ? 'wav'
          : mime.includes('ogg') ? 'ogg'
          : mime.includes('aac') ? 'aac'
          : mime.includes('mp4') ? 'm4a'
          : 'mp3'

        const base64Data = await new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => {
            const result = String(reader.result || '')
            const comma = result.indexOf(',')
            if (comma < 0) reject(new Error('Could not convert offline audio.'))
            else resolve(result.slice(comma + 1))
          }
          reader.onerror = () => reject(reader.error || new Error('Could not read offline audio.'))
          reader.readAsDataURL(track.audioBlob)
        })

        if (requestId !== nativePlaybackRequestRef.current) return

        const savedFile = await Filesystem.writeFile({
          path: `offline-music/${assetId}.${extension}`,
          data: base64Data,
          directory: Directory.Data,
          recursive: true,
        })

        if (requestId !== nativePlaybackRequestRef.current) return

        await NativeAudio.preload({
          assetId,
          assetPath: savedFile.uri,
          isUrl: true,
          volume: muted ? 0.1 : Math.max(0.1, volume / 100),
          notificationMetadata: {
            title: track.title || 'VYBE',
            artist: track.artist || 'Unknown artist',
            album: track.album || 'Offline music',
          },
        })

        if (requestId !== nativePlaybackRequestRef.current) {
          await NativeAudio.unload({ assetId }).catch(() => {})
          return
        }

        nativeActiveAssetIdRef.current = assetId
        await NativeAudio.play({ assetId })

        if (requestId !== nativePlaybackRequestRef.current) return

        setPlaying(true)
        setPlayerLoading(false)
        setPlaybackError('')
      } catch (error) {
        if (requestId !== nativePlaybackRequestRef.current) return
        nativeActiveAssetIdRef.current = null
        setPlaying(false)
        setPlayerLoading(false)
        setPlaybackError(`Offline native playback failed: ${error?.message || error}`)
        console.error('VYBE offline native playback error:', error)
      }

      return
    }

    const objectUrl = URL.createObjectURL(track.audioBlob)
    activeObjectUrlRef.current = objectUrl
    audio.src = objectUrl
    audio.load()
    audio.volume = volume / 100
    audio.muted = muted
    startAudio(audio)
  }

  const downloadTrack = async (track) => {
    if (!offlineReady || downloadingIdsRef.current.has(track.id)) return
    if (downloadedIdsRef.current.has(track.id)) {
      setDownloadMessage(`"${track.title}" is already available offline.`)
      return
    }

    downloadingIdsRef.current.add(track.id)
    try {
      setDownloadProgress(previous => ({ ...previous, [track.id]: { loaded: 0, total: null } }))
      setDownloadMessage('')
      const response = await fetch(`https://vybe-0ipr.onrender.com/api/music/download/${track.id}`)
      if (!response.ok) {
        let message = `Download service returned ${response.status}`
        if (response.headers.get('content-type')?.includes('application/json')) {
          const payload = await response.json()
          if (typeof payload.message === 'string' && payload.message.trim()) {
            message = payload.message
          }
        }
        throw new Error(message)
      }

      const contentType = response.headers.get('content-type') || 'audio/mpeg'
      if (!contentType.toLowerCase().startsWith('audio/')) {
        throw new Error('Download service did not return an audio file')
      }

      const totalHeader = Number(response.headers.get('content-length'))
      const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : null
      const chunks = []
      let loaded = 0
      if (response.body) {
        const reader = response.body.getReader()
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          chunks.push(value)
          loaded += value.byteLength
          setDownloadProgress(previous => ({
            ...previous,
            [track.id]: { loaded, total },
          }))
        }
      } else {
        const chunk = await response.blob()
        chunks.push(chunk)
        loaded = chunk.size
      }

      const audioBlob = new Blob(chunks, { type: contentType })
      if (!audioBlob.size) throw new Error('The audio file was empty')

      const savedTrack = {
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        genre: track.genre,
        category: track.category,
        color: track.color,
        icon: track.icon,
        audioBlob,
        downloadedAt: Date.now()
      }
      await saveOfflineTrack(savedTrack)
      downloadedIdsRef.current.add(track.id)
      setDownloadedTrackIds(new Set(downloadedIdsRef.current))
      setOfflineTracks(previous => [savedTrack, ...previous].sort((a, b) => b.downloadedAt - a.downloadedAt))
      setDownloadMessage(`"${track.title}" is ready to play offline.`)
    } catch (error) {
      console.error(`Could not download "${track.title}":`, error)
      setDownloadMessage(`Could not download "${track.title}": ${error.message}`)
    } finally {
      downloadingIdsRef.current.delete(track.id)
      setDownloadProgress(previous => {
        const next = { ...previous }
        delete next[track.id]
        return next
      })
    }
  }

  const togglePlay = () => {
    if (bengaliCurrentId !== null) {
      const track = findBengaliTrackById(bengaliCurrentId)
      if (!track) {
        setBengaliPlayerStatus('error')
        setPlayerLoading(false)
        setPlaybackError('The selected Bengali song is no longer in the catalogue. Select it again.')
        return
      }
      if (!track.youtubeVideoId) {
        setBengaliPlayerStatus('error')
        setPlayerLoading(false)
        setPlaybackError('In-app playback unavailable: this song has no verified YouTube video ID.')
        return
      }
      if (playbackError) {
        setPlaybackError('')
        setPlayerLoading(true)
        setPlaying(false)
        setBengaliPlayerStatus('loading')
        if (!bengaliEmbedPlayerRef.current?.playVideo()) {
          setBengaliPlayerGeneration(generation => generation + 1)
        }
        return
      }
      if (playing) bengaliEmbedPlayerRef.current?.pauseVideo()
      else {
        setPlaybackError('')
        setPlayerLoading(true)
        setBengaliPlayerStatus('loading')
        bengaliEmbedPlayerRef.current?.playVideo()
      }
      return
    }
    const nativeAssetId = nativeActiveAssetIdRef.current

    if (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      nativeAssetId
    ) {
      if (playing) {
        NativeAudio.pause({ assetId: nativeAssetId })
          .then(() => setPlaying(false))
          .catch(error => {
            console.error('Native pause failed:', error)
            setPlaybackError(`Pause failed: ${error?.message || error}`)
          })
      } else {
        NativeAudio.resume({ assetId: nativeAssetId })
          .then(() => {
            setPlaying(true)
            setPlaybackError('')
          })
          .catch(error => {
            console.error('Native resume failed:', error)
            setPlaybackError(`Resume failed: ${error?.message || error}`)
          })
      }
      return
    }

    const audio = audioRef.current
    if (!audio) return
    if (current === null && offlineCurrentId === null) {
      playTrack(0)
    } else if (audio.paused) {
      startAudio(audio)
    } else {
      audio.pause()
      setPlaying(false)
    }
  }

  const changeBengaliTrack = (direction, automatic = false) => {
    const track = findBengaliTrackById(bengaliCurrentId)
    const queue = bengaliQueueRef.current
    if (!track || !queue) return

    if (automatic && repeatMode === 'one') {
      bengaliEmbedPlayerRef.current?.seekTo(0)
      setProgress(0)
      bengaliEmbedPlayerRef.current?.playVideo()
      return
    }
    if (direction < 0 && !automatic && progress > 3) {
      bengaliEmbedPlayerRef.current?.seekTo(0)
      setProgress(0)
      return
    }

    let { ids } = queue
    let position = queue.position
    if (shuffle && direction > 0 && position + 1 >= ids.length) {
      if (automatic && repeatMode === 'off') {
        setPlaying(false)
        setPlayerLoading(false)
        return
      }
      ids = [track.id, ...shuffleIds(queue.sourceIds.filter(id => id !== track.id))]
      position = 0
      queue.ids = ids
    }

    if (direction < 0) {
      position = (position - 1 + ids.length) % ids.length
    } else if (automatic && repeatMode === 'off' && position === ids.length - 1) {
      setPlaying(false)
      setPlayerLoading(false)
      return
    } else {
      position = (position + 1) % ids.length
    }

    queue.position = position
    const nextTrack = findBengaliTrackById(ids[position])
    if (nextTrack) playBengaliTrack(nextTrack, bengaliMusicCatalog, true)
  }

  const changeTrack = (direction, automatic = false) => {
    if (bengaliCurrentId !== null) {
      changeBengaliTrack(direction, automatic)
      return
    }
    const source = offlineCurrentId !== null ? 'offline' : 'online'
    const collection = source === 'offline'
      ? offlineTracks
      : onlineQueueRef.current
        ? onlineQueueRef.current.map(id => tracks.find(track => track.id === id)).filter(Boolean)
        : tracks
    if (collection.length === 0) return
    const currentTrackId = source === 'offline'
      ? offlineCurrentId
      : current === null ? null : tracks[current].id
    const audio = audioRef.current

    if (automatic && repeatMode === 'one' && audio) {
      audio.currentTime = 0
      setProgress(0)
      startAudio(audio)
      return
    }

    if (direction < 0 && !automatic && progress > 3 && audio) {
      audio.currentTime = 0
      setProgress(0)
      return
    }

    let nextTrack
    if (shuffle) {
      let queue = shuffleQueueRef.current
      const currentIsInQueue = queue?.source === source
        && queue.ids[queue.position] === currentTrackId
      if (!currentIsInQueue) {
        queue = makeShuffleQueue(source, currentTrackId)
      }

      if (direction < 0) {
        if (queue.position > 0) queue.position -= 1
        else if (queue.position < 0) queue.position = 0
      } else if (queue.position + 1 < queue.ids.length) {
        queue.position += 1
      } else {
        if (automatic && repeatMode === 'off') {
          setPlaying(false)
          setPlayerLoading(false)
          return
        }
        const nextRound = shuffleIds(collection
          .map(track => track.id)
          .filter(id => id !== currentTrackId))
        if (nextRound.length === 0 && repeatMode === 'all') nextRound.push(currentTrackId)
        queue.ids.push(...nextRound)
        queue.position += 1
      }

      shuffleQueueRef.current = queue
      nextTrack = collection.find(track => track.id === queue.ids[queue.position])
    } else {
      const currentIndex = currentTrackId === null
        ? -1
        : collection.findIndex(track => track.id === currentTrackId)
      let nextIndex
      if (direction < 0) {
        nextIndex = currentIndex < 0
          ? collection.length - 1
          : (currentIndex - 1 + collection.length) % collection.length
      } else if (automatic && repeatMode === 'off' && currentIndex === collection.length - 1) {
        setPlaying(false)
        setPlayerLoading(false)
        return
      } else {
        nextIndex = (currentIndex + 1) % collection.length
      }
      nextTrack = collection[nextIndex]
    }

    if (!nextTrack) {
      setPlaying(false)
      setPlayerLoading(false)
      return
    }
    if (source === 'offline') {
      playOfflineTrack(nextTrack, shuffle)
    } else {
      playTrack(tracks.indexOf(nextTrack), shuffle)
    }
  }

  const handleTrackEnded = () => {
    setPlaying(false)
    changeTrack(1, true)
  }

  const toggleShuffle = () => {
    const nextShuffle = !shuffle
    setShuffle(nextShuffle)
    if (bengaliCurrentId !== null) {
      const queue = bengaliQueueRef.current
      if (queue) {
        if (nextShuffle) {
          queue.ids = [bengaliCurrentId, ...shuffleIds(queue.sourceIds.filter(id => id !== bengaliCurrentId))]
          queue.position = 0
        } else {
          queue.ids = [...queue.sourceIds]
          queue.position = queue.ids.indexOf(bengaliCurrentId)
        }
      }
      return
    }
    if (nextShuffle) {
      const source = offlineCurrentId !== null ? 'offline' : 'online'
      const currentTrackId = source === 'offline'
        ? offlineCurrentId
        : current === null ? null : tracks[current].id
      const collection = source === 'offline'
        ? offlineTracks
        : onlineQueueRef.current
          ? onlineQueueRef.current.map(id => tracks.find(track => track.id === id)).filter(Boolean)
          : tracks
      shuffleQueueRef.current = makeShuffleQueue(source, currentTrackId, collection)
    } else {
      shuffleQueueRef.current = null
    }
  }

  const cycleRepeatMode = () => {
    setRepeatMode(mode => mode === 'off' ? 'all' : mode === 'all' ? 'one' : 'off')
  }

  const seekTo = (value) => {
    if (bengaliCurrentId !== null) {
      if (duration <= 0) return
      bengaliEmbedPlayerRef.current?.seekTo(value)
      setProgress(value)
      return
    }
    const nativeAssetId = nativeActiveAssetIdRef.current
    if (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      nativeAssetId
    ) {
      NativeAudio.setCurrentTime({ assetId: nativeAssetId, time: value })
        .then(() => setProgress(value))
        .catch(error => {
          console.error('Native seek failed:', error)
          setPlaybackError(`Seek failed: ${error?.message || error}`)
        })
      return
    }

    const audio = audioRef.current
    if (!audio || !Number.isFinite(audio.duration)) return
    audio.currentTime = value
    setProgress(value)
  }

  const changeVolume = (value) => {
    const nextVolume = Number(value)
    setVolume(nextVolume)
    if (nextVolume > 0) lastVolumeRef.current = nextVolume
    setMuted(false)
    if (bengaliCurrentId !== null) {
      bengaliEmbedPlayerRef.current?.setVolume(nextVolume)
      if (nextVolume === 0) bengaliEmbedPlayerRef.current?.mute()
      else bengaliEmbedPlayerRef.current?.unMute()
    }
    const nativeAssetId = nativeActiveAssetIdRef.current
    if (nativeAssetId && Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      NativeAudio.setVolume({
        assetId: nativeAssetId,
        volume: Math.max(0.1, nextVolume / 100),
      }).catch(error => console.error('Native volume change failed:', error))

      if (nextVolume === 0) {
        NativeAudio.pause({ assetId: nativeAssetId }).catch(() => {})
        setPlaying(false)
      }
    }

    if (audioRef.current) {
      audioRef.current.volume = nextVolume / 100
      audioRef.current.muted = false
    }
  }

  const toggleMute = () => {
    const nextMuted = !(muted || volume === 0)
    setMuted(nextMuted)
    if (bengaliCurrentId !== null) {
      if (!nextMuted && volume === 0) {
        setVolume(lastVolumeRef.current)
        bengaliEmbedPlayerRef.current?.setVolume(lastVolumeRef.current)
      }
      if (nextMuted) bengaliEmbedPlayerRef.current?.mute()
      else bengaliEmbedPlayerRef.current?.unMute()
    }
    const nativeAssetId = nativeActiveAssetIdRef.current
    if (nativeAssetId && Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      if (nextMuted) {
        NativeAudio.pause({ assetId: nativeAssetId })
          .then(() => setPlaying(false))
          .catch(error => console.error('Native mute failed:', error))
      } else {
        NativeAudio.setVolume({
          assetId: nativeAssetId,
          volume: Math.max(0.1, (volume || lastVolumeRef.current) / 100),
        }).then(() => NativeAudio.resume({ assetId: nativeAssetId }))
          .then(() => setPlaying(true))
          .catch(error => console.error('Native unmute failed:', error))
      }
    }

    if (audioRef.current) {
      if (!nextMuted && volume === 0) {
        setVolume(lastVolumeRef.current)
        audioRef.current.volume = lastVolumeRef.current / 100
      }
      audioRef.current.muted = nextMuted
    }
  }

  const deleteOfflineTrack = async (track) => {
    setRemovingTrackId(track.id)
    try {
      await removeOfflineTrack(track.id)
      downloadedIdsRef.current.delete(track.id)
      setDownloadedTrackIds(new Set(downloadedIdsRef.current))
      setOfflineTracks(previous => previous.filter(savedTrack => savedTrack.id !== track.id))
      if (offlineCurrentId === track.id) {
        const audio = audioRef.current
        audio?.pause()
        if (audio) {
          audio.removeAttribute('src')
          audio.load()
        }
        if (activeObjectUrlRef.current) {
          URL.revokeObjectURL(activeObjectUrlRef.current)
          activeObjectUrlRef.current = null
        }
        setOfflineCurrentId(null)
        setPlaying(false)
        setProgress(0)
        setDuration(0)
      }
      setDownloadMessage(`"${track.title}" was removed from offline songs.`)
    } catch (error) {
      console.error(`Could not remove "${track.title}" from offline songs:`, error)
      setDownloadMessage(`Could not remove "${track.title}": ${error.message}`)
    } finally {
      setRemovingTrackId(null)
    }
  }

  const createPlaylist = (e) => {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    setPlaylists([...playlists, { id: Date.now(), name, songs: [] }])
    setNewName('')
    setActive('Playlists')
  }

  const addSong = (playlistId, songId) => {
    setPlaylists(old => old.map(p =>
      p.id === playlistId && !p.songs.includes(songId)
        ? { ...p, songs: [...p.songs, songId] }
        : p
    ))
  }

  const removePlaylist = (id) => {
    setPlaylists(old => old.filter(p => p.id !== id))
  }

  const toggleLike = (trackId = selectedTrack?.id) => {
    if (trackId === undefined) return
    setLikedTrackIds(previous => {
      const next = new Set(previous)
      if (next.has(trackId)) next.delete(trackId)
      else next.add(trackId)
      return next
    })
  }

  const bengaliTrack = findBengaliTrackById(bengaliCurrentId)
  const selectedTrack = bengaliTrack || (offlineCurrentId !== null
    ? offlineTracks.find(track => track.id === offlineCurrentId) || null
    : current === null ? null : tracks[current])
  const liked = selectedTrack ? likedTrackIds.has(selectedTrack.id) : false
  const findTrackById = (trackId) => allTrackRecords.find(track => track.id === trackId)
  const filteredTracks = tracks.filter(t =>
    `${t.title} ${t.artist} ${t.album || ''} ${t.genre || ''} ${t.category || ''}`.toLowerCase().includes(query.toLowerCase())
  )
  const filteredBengaliTracks = bengaliMusicCatalog.filter(track =>
    (artistFilter === 'All artists' || track.artists.includes(artistFilter))
      && `${track.title} ${track.artist} ${track.album} ${track.genre}`.toLowerCase().includes(query.toLowerCase())
  )
  const filteredLibraryTracks = musicLibrary.filter(track =>
    (categoryFilter === 'All' || track.category === categoryFilter)
      && `${track.title} ${track.artist} ${track.album} ${track.genre}`.toLowerCase().includes(query.toLowerCase())
  )
  const likedTracks = [...likedTrackIds].map(findTrackById).filter(Boolean)


  // VYBE_MEDIA_SESSION_INTEGRATION
  mediaActionHandlersRef.current = {
    togglePlay,
    changeTrack,
    isPlaying: () => playing,
  }

  useEffect(() => {
    const actions = [
      'play',
      'pause',
      'previoustrack',
      'nexttrack',
    ]

    actions.forEach(action => {
      MediaSession.setActionHandler({ action }, () => {
        const handlers = mediaActionHandlersRef.current

        if (action === 'play') {
          if (!handlers.isPlaying?.()) handlers.togglePlay?.()
        } else if (action === 'pause') {
          if (handlers.isPlaying?.()) handlers.togglePlay?.()
        } else if (action === 'previoustrack') {
          handlers.changeTrack?.(-1)
        } else if (action === 'nexttrack') {
          handlers.changeTrack?.(1)
        }
      }).catch(error => console.warn('Media action registration:', error))
    })

    return () => {
      actions.forEach(action => {
        MediaSession.setActionHandler({ action }, null)
          .catch(() => {})
      })
    }
  }, [])

  useEffect(() => {
    const updateMediaSession = async () => {
      try {
        if (!selectedTrack) {
          await MediaSession.setPlaybackState({ playbackState: 'none' })
          return
        }

        const artworkUrl = selectedTrack.artworkUrl
          || selectedTrack.coverUrl
          || selectedTrack.imageUrl

        await MediaSession.setMetadata({
          title: selectedTrack.title || 'Unknown track',
          artist: selectedTrack.artist || 'Unknown artist',
          album: selectedTrack.album || 'VYBE Music',
          ...(artworkUrl ? {
            artwork: [{ src: artworkUrl, sizes: '512x512' }]
          } : {}),
        })

        await MediaSession.setPlaybackState({
          playbackState: playing ? 'playing' : 'paused'
        })

        if (Number.isFinite(duration) && duration > 0) {
          await MediaSession.setPositionState({
            duration,
            position: Math.min(progress, duration),
            playbackRate: 1,
          })
        }
      } catch (error) {
        console.warn('VYBE Media Session update failed:', error)
      }
    }

    updateMediaSession()
  }, [selectedTrack, playing, progress, duration, bengaliCurrentId])

  if (!authData) return <Auth onLogin={(data) => {
    localStorage.setItem('vybe_auth', JSON.stringify(data))
    setAuthData(data)
  }} />

  return (
    <div className="app">
      <audio ref={audioRef}
        preload="metadata"
        onTimeUpdate={e => setProgress(e.currentTarget.currentTime)}
        onLoadedMetadata={e => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onDurationChange={e => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onLoadStart={() => setPlayerLoading(true)}
        onCanPlay={() => setPlayerLoading(false)}
        onWaiting={() => setPlayerLoading(true)}
        onPlaying={() => {
          setPlayerLoading(false)
          setPlaybackError('')
          setPlaying(true)
        }}
        onError={e => {
          const mediaError = e.currentTarget.error
          const message = mediaError?.code === 2
            ? 'The audio connection was interrupted. Check your connection and try again.'
            : mediaError?.code === 3
              ? 'This audio file could not be decoded.'
              : mediaError?.code === 4
                ? 'This audio format is not supported.'
                : 'This track could not be loaded. Try another song.'
          reportPlaybackError(new Error(message))
        }}
        onEnded={handleTrackEnded}
      />

      <aside className="sidebar">
        <div className="brand"><span className="brand-icon">♫</span> VYBE<span className="brand-dot">.</span></div>
        <nav>
          <button className={active === 'Home' ? 'nav-item selected' : 'nav-item'} onClick={() => setActive('Home')}><Home /> Home</button>
          <button className={active === 'Search' ? 'nav-item selected' : 'nav-item'} onClick={() => setActive('Search')}><Search /> Search</button>
          <button className={active === 'Explore' ? 'nav-item selected' : 'nav-item'} onClick={() => setActive('Explore')}><Compass /> Explore</button>
        </nav>
        <div className="library-heading"><Library size={19} /> YOUR LIBRARY</div>
        <div className="library-links">
          <button onClick={() => setActive('Library')}>Bengali music</button>
          <button onClick={() => setActive('Playlists')}>Your playlists</button>
          <button onClick={() => setActive('Liked Songs')}>Liked songs</button>
          <button onClick={() => setActive('Recently Played')}>Recently played</button>
          <button onClick={() => setActive('Offline Songs')}>Offline songs</button>
          <button onClick={() => setActive('Create')}> <Plus size={15} /> Create playlist</button>
        </div>
        <div className="sidebar-bottom">Made for music lovers.<br /><span>Listen. Feel. Repeat.</span></div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="nav-arrows"><button onClick={() => setActive('Home')}>‹</button><button onClick={() => setActive('Search')}>›</button></div>
          <div className="profile">
            <span className="avatar">{(authData?.user?.name || 'V').charAt(0).toUpperCase()}</span>
            <span>{authData?.user?.name || 'User'}</span>
            <button onClick={() => {
              localStorage.removeItem('vybe_auth')
              setAuthData(null)
            }}>Logout</button>
          </div>
        </header>

        {active === 'Home' && <>
          <section className="welcome">
            <p className="eyebrow">YOUR MUSIC. YOUR WORLD.</p>
            <h1>Feel every <span>beat.</span></h1>
            <p className="welcome-text">Discover your sound. Find your rhythm. Make every moment yours.</p>
            <button className="explore-btn" onClick={() => playTrack(0)}><Play size={17} fill="currentColor" /> Play music</button>
            <div className="orb orb-one"></div><div className="orb orb-two"></div>
          </section>
          <section className="section">
            <div className="section-title"><div><p className="eyebrow">MADE FOR YOU</p><h2>Your daily mixes</h2></div><button className="see-all" onClick={() => setActive('Library')}>Browse music library</button></div>
            <div className="mix-grid">
              {demoTracks.map((track, index) => (
                <button className="mix-card" key={track.id} onClick={() => playTrack(index)}>
                  <div className={`mix-art ${track.color}`}><span>{track.icon}</span><div className="art-play"><Play fill="currentColor" /></div></div>
                  <strong>{track.title}</strong><p>{track.artist} · Demo mix</p>
                </button>
              ))}
            </div>
          </section>
        </>}

        {active === 'Search' && <section className="section page-section">
          <p className="eyebrow">FIND YOUR SOUND</p>
          <h2 className="page-title">Search music</h2>
          <div className="search-box"><Search /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="What do you want to listen to?" autoFocus /></div>
          <h3 className="subheading">Songs</h3>
          <div className="song-list">
            {filteredTracks.map(t => {
              const progressState = downloadProgress[t.id]
              const isDownloaded = downloadedTrackIds.has(t.id)
              const percent = progressState?.total
                ? Math.min(100, Math.round(progressState.loaded / progressState.total * 100))
                : null
              return <div className="song-download-item" key={t.id}>
                <div className="song-row">
                  <div className={`song-icon ${t.color}`}>{t.icon}</div>
                  <div className="song-name"><strong>{t.title}</strong><span>{t.artist}{t.album ? ` · ${t.album} · ${t.genre}` : ''}</span></div>
                  <button className="small-play" onClick={() => playTrackById(t.id)} aria-label={`Play ${t.title}`}><Play size={17} /></button>
                  <button className={`small-play${likedTrackIds.has(t.id) ? ' liked' : ''}`} onClick={() => toggleLike(t.id)} aria-label={likedTrackIds.has(t.id) ? `Unlike ${t.title}` : `Like ${t.title}`}><Heart size={17} fill={likedTrackIds.has(t.id) ? 'currentColor' : 'none'} /></button>
                  <button
                    className="small-play download-button"
                    onClick={() => downloadTrack(t)}
                    disabled={!offlineReady || Boolean(progressState) || isDownloaded}
                    title={isDownloaded ? 'Downloaded for offline' : 'Download for offline'}
                    aria-label={isDownloaded ? `${t.title} downloaded` : `Download ${t.title} for offline`}
                  >
                    {progressState
                      ? <LoaderCircle size={17} className="loading-spinner" />
                      : isDownloaded ? <Check size={17} /> : <Download size={17} />}
                  </button>
                  <select aria-label={`Add ${t.title} to playlist`} defaultValue="" onChange={e => { if (e.target.value) addSong(Number(e.target.value), t.id); e.target.value = '' }}>
                    <option value="">+ Playlist</option>
                    {playlists.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                {progressState && <div className="download-progress">
                  <div
                    className={`download-progress-bar${percent === null ? ' indeterminate' : ''}`}
                    style={percent === null ? undefined : { width: `${percent}%` }}
                    role="progressbar"
                    aria-label={`Downloading ${t.title}`}
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow={percent === null ? undefined : percent}
                  />
                  <span>{percent === null ? 'Downloading…' : `${percent}%`}</span>
                </div>}
              </div>
            })}
            {filteredTracks.length === 0 && filteredBengaliTracks.length === 0 && <p className="empty-message">No songs found. Try another search.</p>}
          </div>
          {query.trim() && filteredBengaliTracks.length > 0 && <section className="search-catalog-results">
            <h3 className="subheading">Bengali catalog · In-app playback</h3>
            {filteredBengaliTracks.map(track => (
              <div className="song-row" key={track.id}>
                <img className="song-icon catalog-search-cover" src={track.artworkUrl} alt="" loading="lazy" />
                <div className="song-name"><strong>{track.title}</strong><span>{track.artist} · {track.album}</span></div>
                <button className="small-play" onClick={() => playBengaliTrack(track, filteredBengaliTracks)} aria-label={`Play ${track.title} in VYBE`} title={track.youtubeVideoId ? 'Play in VYBE' : 'In-app playback unavailable'}>
                  <Play size={17} />
                </button>
                <button className={`small-play${likedTrackIds.has(track.id) ? ' liked' : ''}`} onClick={() => toggleLike(track.id)} aria-label={likedTrackIds.has(track.id) ? `Unlike ${track.title}` : `Like ${track.title}`}>
                  <Heart size={17} fill={likedTrackIds.has(track.id) ? 'currentColor' : 'none'} />
                </button>
                <select aria-label={`Add ${track.title} to playlist`} defaultValue="" onChange={e => { if (e.target.value) addSong(Number(e.target.value), track.id); e.target.value = '' }}>
                  <option value="">+ Playlist</option>
                  {playlists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}
                </select>
              </div>
            ))}
          </section>}
          {downloadMessage && <p className={`download-message${downloadMessage.startsWith('Could not') ? ' error-message' : ''}`} role={downloadMessage.startsWith('Could not') ? 'alert' : 'status'}>{downloadMessage}</p>}
        </section>}

        {active === 'Library' && <section className="section page-section music-library-page">
          <p className="eyebrow">SOURCE-VERIFIED BENGALI RECORDINGS</p>
          <h2 className="page-title">Bengali music</h2>
          <p className="library-intro">Play verified recordings inside VYBE through official embedded streams. Songs without a verified playable embed are marked unavailable; Bengali streams are not downloadable or available offline.</p>
          <div className="search-box library-search"><Search /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search songs, artists, albums, or genres" /></div>
          <label className="artist-filter">
            <span>ARTIST</span>
            <select value={artistFilter} onChange={e => setArtistFilter(e.target.value)} aria-label="Filter Bengali songs by artist">
              <option value="All artists">All artists</option>
              {bengaliArtists.map(artist => <option key={artist} value={artist}>{artist}</option>)}
            </select>
          </label>
          <div className="bengali-artist-sections">
            {(artistFilter === 'All artists' ? bengaliArtists : [artistFilter]).map(artist => {
              const artistTracks = filteredBengaliTracks.filter(track => track.artists.includes(artist))
              if (artistFilter === 'All artists' && artistTracks.length === 0) return null
              return <section className="library-category" key={artist}>
                <div className="library-category-heading">
                  <div><p className="eyebrow">BENGALI ARTIST</p><h3>{artist}</h3><span>{artistTracks.length} {artistTracks.length === 1 ? 'recording' : 'recordings'}</span></div>
                </div>
                <div className="library-track-grid bengali-track-grid">
                  {artistTracks.map(track => (
                    <article className="library-track-card bengali-track-card" key={track.id}>
                      <button className="bengali-cover" onClick={() => playBengaliTrack(track, artistTracks)} aria-label={`Play ${track.title} in VYBE`} title={track.youtubeVideoId ? 'Play in VYBE' : 'In-app playback unavailable'}>
                        <span className="bengali-cover-fallback">{track.title}</span>
                        <img src={track.artworkUrl} alt={`${track.album} cover art`} loading="lazy" onError={e => { e.currentTarget.style.display = 'none' }} />
                        <i><Play fill="currentColor" /></i>
                      </button>
                      <div className="library-track-info">
                        <strong title={track.title}>{track.title}</strong>
                        <span title={track.artist}>{track.artist}</span>
                        <span title={track.album}>{track.album}</span>
                        <span className="bengali-genre">{track.genre}</span>
                      </div>
                      <div className="bengali-track-actions">
                        <button className={`small-play${likedTrackIds.has(track.id) ? ' liked' : ''}`} onClick={() => toggleLike(track.id)} aria-label={likedTrackIds.has(track.id) ? `Unlike ${track.title}` : `Like ${track.title}`}>
                          <Heart size={17} fill={likedTrackIds.has(track.id) ? 'currentColor' : 'none'} />
                        </button>
                        <select aria-label={`Add ${track.title} to playlist`} defaultValue="" onChange={e => { if (e.target.value) addSong(Number(e.target.value), track.id); e.target.value = '' }}>
                          <option value="">+ Playlist</option>
                          {playlists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}
                        </select>
                        <button className="bengali-listen-button" onClick={() => playBengaliTrack(track, artistTracks)} title={track.youtubeVideoId ? 'Play in VYBE' : 'In-app playback unavailable'}><Play size={13} /> Play</button>
                      </div>
                    </article>
                  ))}
                </div>
                {artistTracks.length === 0 && <p className="artist-no-results">No source-verified Bengali recordings are listed for this artist yet.</p>}
              </section>
            })}
          </div>
          {filteredBengaliTracks.length === 0 && artistFilter === 'All artists' && <div className="empty-state"><Music2 /><div><strong>No Bengali songs found</strong><p>Try another title, artist, album, or genre.</p></div></div>}
        </section>}

        {(active === 'Create' || active === 'Playlists') && <section className="section page-section">
          <p className="eyebrow">YOUR COLLECTION</p>
          <h2 className="page-title">{active === 'Create' ? 'Create a playlist' : 'Your playlists'}</h2>
          <form className="create-form" onSubmit={createPlaylist}>
            <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Give your playlist a name..." />
            <button type="submit"><Plus size={17} /> Create</button>
          </form>
          {playlists.length === 0 && <div className="empty-state"><ListMusic size={28} /><div><strong>No playlists yet</strong><p>Create your first playlist above.</p></div></div>}
          <div className="playlist-grid">
            {playlists.map(p => <div className="playlist-card" key={p.id}>
              <div className="playlist-art"><ListMusic size={35} /></div>
              <div className="playlist-details"><strong>{p.name}</strong><span>{p.songs.length} songs</span></div>
              <button className="delete-playlist" onClick={() => removePlaylist(p.id)} aria-label="Delete playlist"><X size={17} /></button>
              {p.songs.map(id => {
                const t = findTrackById(id)
                if (!t) return null
                return <button className="playlist-song" key={id} onClick={() => playTrackById(id)}><Play size={13} /> {t.title}</button>
              })}
              <select aria-label={`Add song to ${p.name}`} defaultValue="" onChange={e => { if (e.target.value) addSong(p.id, Number(e.target.value)); e.target.value = '' }}>
                <option value="">+ Add a song</option>
                {allTrackRecords.filter(t => !p.songs.includes(t.id)).map(t => <option key={t.id} value={t.id}>{t.title} · {t.artist}</option>)}
              </select>
            </div>)}
          </div>
        </section>}

        {active === 'Explore' && <section className="section page-section">
          <p className="eyebrow">SEPARATE FROM THE BENGALI CATALOG</p><h2 className="page-title">VYBE instrumental demos</h2>
          <p className="library-intro">These locally playable instrumental demos are separate from real Bengali recordings. Their former language labels are collection tags, not claims about vocal songs or artists.</p>
          <button className="explore-btn library-explore-button" onClick={() => setActive('Library')}><Library size={16} /> Browse Bengali music</button>
          <div className="search-box library-search"><Search /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search demo titles, albums, or styles" /></div>
          <div className="library-filters" aria-label="Filter VYBE instrumental demos">
            {['All', ...libraryCategories].map(category => (
              <button key={category} className={categoryFilter === category ? 'active' : ''} onClick={() => setCategoryFilter(category)}>
                {category === 'All' ? 'All demos' : `${category} tag`}
              </button>
            ))}
          </div>
          {libraryCategories.filter(category => categoryFilter === 'All' || categoryFilter === category).map(category => {
            const categoryTracks = filteredLibraryTracks.filter(track => track.category === category)
            if (categoryTracks.length === 0) return null
            return <section className="library-category" key={category}>
              <div className="library-category-heading">
                <div><p className="eyebrow">VYBE ORIGINAL INSTRUMENTALS</p><h3>{category} tag · Demo collection</h3><span>{categoryTracks.length} locally playable demos</span></div>
                <div className="library-play-actions">
                  <button onClick={() => playCollection(categoryTracks)}><Play size={15} fill="currentColor" /> Play all</button>
                  <button onClick={() => playCollection(categoryTracks, true)}><Shuffle size={15} /> Shuffle</button>
                </div>
              </div>
              <div className="library-track-grid">
                {categoryTracks.map(track => {
                  const progressState = downloadProgress[track.id]
                  const percent = progressState?.total
                    ? Math.min(100, Math.round(progressState.loaded / progressState.total * 100))
                    : null
                  return <article className="library-track-card" key={track.id}>
                    <button className={`library-cover ${track.color}`} onClick={() => playTrackById(track.id)} aria-label={`Play ${track.title}`}>
                      <span>{track.icon}</span><strong>{track.title}</strong><small>VYBE ORIGINAL</small><i><Play fill="currentColor" /></i>
                    </button>
                    <div className="library-track-info"><strong>{track.title}</strong><span>{track.artist}</span><span>{track.album} · {track.genre}</span></div>
                    <div className="library-track-actions">
                      <button className={`small-play${likedTrackIds.has(track.id) ? ' liked' : ''}`} onClick={() => toggleLike(track.id)} aria-label={likedTrackIds.has(track.id) ? `Unlike ${track.title}` : `Like ${track.title}`}><Heart size={17} fill={likedTrackIds.has(track.id) ? 'currentColor' : 'none'} /></button>
                      <select aria-label={`Add ${track.title} to playlist`} defaultValue="" onChange={e => { if (e.target.value) addSong(Number(e.target.value), track.id); e.target.value = '' }}>
                        <option value="">+ Playlist</option>
                        {playlists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}
                      </select>
                      <button className="small-play" onClick={() => downloadTrack(track)} disabled={!offlineReady || Boolean(progressState) || downloadedTrackIds.has(track.id)} aria-label={downloadedTrackIds.has(track.id) ? `${track.title} downloaded` : `Download ${track.title} for offline`}>
                        {progressState ? <LoaderCircle size={17} className="loading-spinner" /> : downloadedTrackIds.has(track.id) ? <Check size={17} /> : <Download size={17} />}
                      </button>
                    </div>
                    {progressState && <div className="library-download-progress">
                      <div
                        className={`download-progress-bar${percent === null ? ' indeterminate' : ''}`}
                        style={percent === null ? undefined : { width: `${percent}%` }}
                        role="progressbar"
                        aria-label={`Downloading ${track.title}`}
                        aria-valuemin="0"
                        aria-valuemax="100"
                        aria-valuenow={percent === null ? undefined : percent}
                      />
                      <span>{percent === null ? 'Downloading…' : `${percent}%`}</span>
                    </div>}
                  </article>
                })}
              </div>
            </section>
          })}
          {filteredLibraryTracks.length === 0 && <div className="empty-state"><Music2 /><div><strong>No demo tracks found</strong><p>Try a different search or collection tag.</p></div></div>}
          {downloadMessage && <p className={`download-message${downloadMessage.startsWith('Could not') ? ' error-message' : ''}`} role={downloadMessage.startsWith('Could not') ? 'alert' : 'status'}>{downloadMessage}</p>}
        </section>}

        {active === 'Liked Songs' && <section className="section page-section">
          <p className="eyebrow">YOUR FAVOURITES</p><h2 className="page-title">Liked songs</h2>
          {likedTracks.length === 0
            ? <div className="empty-state"><Heart /><div><strong>No liked songs yet</strong><p>Tap a heart beside any song to save it here.</p></div></div>
            : <div className="liked-track-list">{likedTracks.map(track => (
              <div className="song-row liked-song-row" key={track.id}>
                {track.artworkUrl
                  ? <img className="song-icon catalog-search-cover" src={track.artworkUrl} alt="" loading="lazy" />
                  : <div className={`song-icon ${track.color}`}>{track.icon}</div>}
                <div className="song-name"><strong>{track.title}</strong><span>{track.artist}{track.album ? ` · ${track.album}` : ''}</span></div>
                <button className="small-play" onClick={() => playTrackById(track.id)} aria-label={`Play ${track.title} in VYBE`} title={track.youtubeVideoId ? 'Play in VYBE' : 'In-app playback unavailable'}><Play size={17} /></button>
                <button className="small-play liked" onClick={() => toggleLike(track.id)} aria-label={`Unlike ${track.title}`}><Heart size={17} fill="currentColor" /></button>
              </div>
            ))}</div>}
        </section>}

        {active === 'Offline Songs' && <section className="section page-section offline-page">
          <div className="offline-hero">
            <div className="offline-hero-copy">
              <p className="eyebrow">YOUR DOWNLOADS</p>
              <h2>Offline songs</h2>
              <p>Your favorites, ready wherever the day takes you.</p>
              <div className="offline-count"><span>{offlineTracks.length}</span> {offlineTracks.length === 1 ? 'song saved' : 'songs saved'}</div>
            </div>
            <div className="offline-hero-art"><WifiOff aria-hidden="true" /></div>
          </div>
          {downloadMessage && <p className={`download-message${downloadMessage.startsWith('Could not') ? ' error-message' : ''}`} role={downloadMessage.startsWith('Could not') ? 'alert' : 'status'}>{downloadMessage}</p>}
          {offlineLoadError && <p className="download-message error-message" role="alert">{offlineLoadError}</p>}
          {!offlineReady ? (
            <div className="offline-loading" role="status"><LoaderCircle className="loading-spinner" /> Loading your offline library...</div>
          ) : offlineLoadError ? null : offlineTracks.length === 0 ? (
            <div className="offline-empty">
              <div className="offline-empty-icon"><Music2 /></div>
              <strong>Your offline library is waiting</strong>
              <p>Save songs from Search and they’ll be here whenever you’re offline.</p>
              <button onClick={() => setActive('Search')}><Search size={16} /> Find songs</button>
            </div>
          ) : (
            <div className="offline-library">
              <div className="offline-list-heading">
                <span>#</span><span>Title</span><span>Downloaded</span><span>Size</span><span aria-label="Actions"></span>
              </div>
              <div className="offline-list">
                {offlineTracks.map((t, index) => (
                  <div className="offline-row" key={t.id}>
                    <span className="offline-track-number">{offlineCurrentId === t.id && playing ? <span className="playing-indicator">♫</span> : String(index + 1).padStart(2, '0')}</span>
                    <div className="offline-track-main">
                      <div className={`song-icon ${t.color}`}>{t.icon}</div>
                      <div className="song-name"><strong>{t.title}</strong><span>{t.artist}</span></div>
                    </div>
                    <span className="offline-date">{formatDownloadDate(t.downloadedAt)}</span>
                    <span className="offline-size">{formatBytes(t.audioBlob?.size) || '—'}</span>
                    <div className="offline-actions">
                      <button
                        className="offline-play"
                        onClick={() => playOfflineTrack(t)}
                        aria-label={`Play ${t.title} offline`}
                        title="Play offline"
                      >
                        {offlineCurrentId === t.id && playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
                      </button>
                      <button
                        className="offline-delete"
                        onClick={() => deleteOfflineTrack(t)}
                        disabled={removingTrackId === t.id}
                        aria-label={`Delete ${t.title} download`}
                        title="Remove download"
                      >
                        {removingTrackId === t.id ? <LoaderCircle size={17} className="loading-spinner" /> : <Trash2 size={17} />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>}

        {active === 'Recently Played' && <section className="section page-section"><p className="eyebrow">YOUR HISTORY</p><h2 className="page-title">Recently played</h2><div className="empty-state"><Music2 /><div><strong>{selectedTrack?.title || 'Nothing played yet'}</strong><p>Your current listening history.</p></div></div></section>}
      </main>

      {bengaliTrack && <aside className="bengali-player-panel" aria-label="Bengali music player">
        <div className="bengali-player-heading">
          <img src={bengaliTrack.artworkUrl} alt="" />
          <div><span>IN-APP BENGALI PLAYER</span><strong>{bengaliTrack.title}</strong><small>{bengaliTrack.artist}</small></div>
          <button onClick={() => {
            bengaliEmbedPlayerRef.current?.pauseVideo()
            setBengaliCurrentId(null)
            bengaliQueueRef.current = null
            setPlaying(false)
            setPlayerLoading(false)
            setPlaybackError('')
            setBengaliPlayerStatus('paused')
          }} aria-label="Close Bengali player"><X size={18} /></button>
        </div>
        {bengaliTrack.youtubeVideoId
          ? <>
            <BengaliEmbedPlayer
              key={bengaliPlayerGeneration}
              ref={bengaliEmbedPlayerRef}
              videoId={bengaliTrack.youtubeVideoId}
              startSeconds={bengaliTrack.youtubeStartSeconds ?? 0}
              volume={volume}
              muted={muted}
              onStatusChange={status => {
                setBengaliPlayerStatus(status)
                setPlaying(status === 'playing')
                setPlayerLoading(status === 'loading')
                if (status === 'playing') setPlaybackError('')
              }}
              onProgress={({ currentTime, duration: trackDuration }) => {
                if (Number.isFinite(trackDuration) && trackDuration > 0) {
                  setDuration(trackDuration)
                  if (Number.isFinite(currentTime)) setProgress(Math.min(currentTime, trackDuration))
                }
              }}
              onEnded={() => changeTrack(1, true)}
              onError={({ code, message }) => {
                setPlaybackError(code === null ? message : `YouTube error ${code}: ${message}`)
                setBengaliPlayerStatus('error')
                setPlaying(false)
                setPlayerLoading(false)
              }}
            />
            {playbackError && <div className="bengali-player-message" role="alert">{playbackError}</div>}
          </>
          : <div className="bengali-player-message" role={playbackError ? 'alert' : 'status'}>
            {playbackError || 'In-app playback unavailable for this song.'}
          </div>}
        <div className="bengali-player-actions">
          <div className={`bengali-player-status is-${bengaliPlayerStatus}`} role="status">
            {bengaliPlayerStatusLabels[bengaliPlayerStatus] || 'Loading'}
          </div>
          {bengaliTrack.youtubeVideoId && <button
            className="bengali-player-play"
            onClick={togglePlay}
            disabled={playerLoading}
            aria-label={playing ? 'Pause Bengali song' : 'Play Bengali song'}
          >
            {playerLoading
              ? <LoaderCircle className="loading-spinner" size={15} />
              : playing
                ? <Pause size={15} fill="currentColor" />
                : <Play size={15} fill="currentColor" />}
            {playing ? 'Pause' : 'Play'}
          </button>}
        </div>
      </aside>}

      <footer className="player">
        <div className="track-info">
          <button className="track-expand" onClick={() => setExpandedPlayer(true)} aria-label="Expand music player">
            <div className={`track-art ${selectedTrack?.color || ''}`}>{selectedTrack?.artworkUrl ? <img src={selectedTrack.artworkUrl} alt="" /> : selectedTrack?.icon || <Music2 />}</div>
            <div className="track-info-copy"><strong>{selectedTrack?.title || 'Choose a song'}</strong><p>{selectedTrack?.artist || 'Ready when you are'}</p></div>
          </button>
          <button className={liked ? 'like liked' : 'like'} onClick={() => toggleLike()}><Heart fill={liked ? 'currentColor' : 'none'} /></button>
          <button className="expand-player-button" onClick={() => setExpandedPlayer(true)} aria-label="Open expanded player" title="Expand player"><Maximize2 size={16} /></button>
        </div>
        <div className="player-controls">
          <div className="control-buttons">
            <button className={`player-mode-button${shuffle ? ' active' : ''}`} onClick={toggleShuffle} aria-label={`Shuffle ${shuffle ? 'on' : 'off'}`} aria-pressed={shuffle} title="Shuffle"><Shuffle /></button>
            <button onClick={() => changeTrack(-1)} aria-label="Previous track" title="Previous"><SkipBack /></button>
            <button className="play-button" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'} disabled={Boolean(bengaliTrack && playerLoading)}>
              {playerLoading ? <LoaderCircle className="loading-spinner" /> : playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
            <button onClick={() => changeTrack(1)} aria-label="Next track" title="Next"><SkipForward /></button>
            <button
              className={`player-mode-button${repeatMode !== 'off' ? ' active' : ''}`}
              onClick={cycleRepeatMode}
              aria-label={`Repeat ${repeatMode}`}
              aria-pressed={repeatMode !== 'off'}
              title={`Repeat ${repeatMode}`}
            >
              {repeatMode === 'one' ? <Repeat1 /> : <Repeat />}
            </button>
          </div>
          <div className="progress player-progress">
            <span>{formatTime(progress)}</span>
            <input aria-label="Song progress" type="range" min="0" max={duration} step="0.1" value={Math.min(progress, duration)} disabled={!selectedTrack || duration <= 0} onChange={e => seekTo(Number(e.target.value))} />
            <span>{formatTime(duration)}</span>
          </div>
        </div>
        <div className="volume-controls">
          <button className="mute-button" onClick={toggleMute} aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'} title={muted || volume === 0 ? 'Unmute' : 'Mute'}>
            {muted || volume === 0 ? <VolumeX /> : <Volume2 />}
          </button>
          <input aria-label="Volume" type="range" min="0" max="100" value={muted ? 0 : volume} onChange={e => changeVolume(e.target.value)} />
        </div>
        {playbackError && !bengaliTrack && <div className="player-error-banner" role="alert">{playbackError}</div>}
      </footer>
      {expandedPlayer && <div className="expanded-player-backdrop" onMouseDown={e => {
        if (e.target === e.currentTarget) setExpandedPlayer(false)
      }}>
        <section className="expanded-player" role="dialog" aria-modal="true" aria-label="Expanded music player">
          <header className="expanded-player-header">
            <button className="expanded-close" onClick={() => setExpandedPlayer(false)} aria-label="Close expanded player"><ChevronDown /></button>
            <div><span>VYBE PLAYER</span><strong>NOW PLAYING</strong></div>
            <span className="expanded-header-spacer" />
          </header>
          <div className="expanded-player-body">
            <div className={`expanded-cover ${selectedTrack?.color || ''}`}>
              {selectedTrack?.artworkUrl ? <img src={selectedTrack.artworkUrl} alt="" /> : selectedTrack?.icon || <Music2 />}
              <span className="expanded-cover-glow" />
            </div>
            <div className="expanded-track-details">
              <div><span className="eyebrow">PLAYING {bengaliTrack ? 'BENGALI STREAM' : offlineCurrentId !== null ? 'OFFLINE' : 'ON VYBE'}</span><h2>{selectedTrack?.title || 'Choose a song'}</h2><p>{selectedTrack?.artist || 'Your music, your world'}</p></div>
              <button className={liked ? 'like liked' : 'like'} onClick={() => toggleLike()} aria-label={liked ? 'Unlike song' : 'Like song'}><Heart fill={liked ? 'currentColor' : 'none'} /></button>
            </div>
            {playbackError && <p className="expanded-player-error" role="alert">{playbackError}</p>}
            <div className="expanded-controls">
              <div className="control-buttons">
                <button className={`player-mode-button${shuffle ? ' active' : ''}`} onClick={toggleShuffle} aria-label={`Shuffle ${shuffle ? 'on' : 'off'}`} aria-pressed={shuffle}><Shuffle /></button>
                <button onClick={() => changeTrack(-1)} aria-label="Previous track"><SkipBack /></button>
                <button className="play-button" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'} disabled={Boolean(bengaliTrack && playerLoading)}>
                  {playerLoading ? <LoaderCircle className="loading-spinner" /> : playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
                </button>
                <button onClick={() => changeTrack(1)} aria-label="Next track"><SkipForward /></button>
                <button className={`player-mode-button${repeatMode !== 'off' ? ' active' : ''}`} onClick={cycleRepeatMode} aria-label={`Repeat ${repeatMode}`} aria-pressed={repeatMode !== 'off'}>
                  {repeatMode === 'one' ? <Repeat1 /> : <Repeat />}
                </button>
              </div>
              <div className="progress expanded-progress">
                <span>{formatTime(progress)}</span>
                <input aria-label="Song progress" type="range" min="0" max={duration} step="0.1" value={Math.min(progress, duration)} disabled={!selectedTrack || duration <= 0} onChange={e => seekTo(Number(e.target.value))} />
                <span>{formatTime(duration)}</span>
              </div>
            </div>
            <div className="expanded-volume">
              <button className="mute-button" onClick={toggleMute} aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}>
                {muted || volume === 0 ? <VolumeX /> : <Volume2 />}
              </button>
              <span>VOLUME</span>
              <input aria-label="Volume" type="range" min="0" max="100" value={muted ? 0 : volume} onChange={e => changeVolume(e.target.value)} />
            </div>
          </div>
        </section>
      </div>}
    </div>
  )
}

export default App
