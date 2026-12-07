'use client'

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type mapboxgl from 'mapbox-gl'
import {
  Compass,
  Layers,
  LocateFixed,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Search,
  ShieldAlert,
} from 'lucide-react'
import { circlePolygonGeoJson, formatDistance, formatDuration } from '@/lib/geo'
import type {
  GeoLineString,
  Geofence,
  SafetyIncident,
  SchoolCampus,
  Station,
  TransportRoute,
  VehicleLiveSummary,
} from '@/lib/types'

const MAPBOX_PUBLIC_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || ''

export type MapStyleMode = 'streets' | 'satellite' | 'satellite-streets'

export interface MapSearchResult {
  id: string
  name: string
  longitude: number
  latitude: number
  source?: string
}

export interface GoDropMapProps {
  mode?: 'command' | 'picker' | 'route' | 'parent' | 'driver' | 'matron' | 'playback'
  compact?: boolean
  heightClass?: string
  selectable?: boolean
  initialPoint?: { latitude: number; longitude: number; address?: string }
  pointLabel?: string
  onSelectPoint?: (point: { latitude: number; longitude: number; address?: string }) => void
  campuses?: SchoolCampus[]
  stations?: Station[]
  routes?: TransportRoute[]
  selectedRouteId?: string
  orderedStopIds?: string[]
  previewGeometry?: GeoLineString | null
  alternativeGeometry?: GeoLineString | null
  geofences?: Geofence[]
  liveVehicles?: VehicleLiveSummary[]
  selectedVehicleId?: string
  onSelectVehicle?: (vehicleId: string) => void
  onSelectStation?: (stationId: string) => void
  incidents?: SafetyIncident[]
  playbackTrace?: [number, number][]
  playbackPosition?: { latitude: number; longitude: number; heading?: number; label?: string } | null
  showControls?: boolean
  showSearch?: boolean
  showLegend?: boolean
  showVehicles?: boolean
  followBuses?: boolean
  fitBoundsSignal?: number
  fitLeftPadding?: number
  topBarLeft?: ReactNode
}

const FALLBACK_VECTOR_STYLE: mapboxgl.StyleSpecification = {
  version: 8,
  name: 'Go Drop Vector Canvas',
  sources: {
    'dar-coast': {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { kind: 'ocean' },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [39.24, -6.58],
                  [39.42, -6.58],
                  [39.42, -6.92],
                  [39.285, -6.92],
                  [39.28, -6.82],
                  [39.268, -6.76],
                  [39.235, -6.69],
                  [39.21, -6.64],
                  [39.24, -6.58],
                ],
              ],
            },
          },
        ],
      },
    },
  },
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#eef4f1' },
    },
    {
      id: 'water-reference',
      type: 'fill',
      source: 'dar-coast',
      paint: { 'fill-color': '#d7eae8', 'fill-opacity': 0.85 },
    },
  ],
}

function getStyleSpec(mode: MapStyleMode): string | mapboxgl.StyleSpecification {
  if (!MAPBOX_PUBLIC_TOKEN) return FALLBACK_VECTOR_STYLE
  if (mode === 'satellite') return 'mapbox://styles/mapbox/satellite-v9'
  if (mode === 'satellite-streets') return 'mapbox://styles/mapbox/satellite-streets-v12'
  return 'mapbox://styles/mapbox/streets-v12'
}

export function GoDropMap({
  mode = 'command',
  compact = false,
  heightClass,
  selectable = false,
  initialPoint,
  pointLabel = 'Selected location',
  onSelectPoint,
  campuses = [],
  stations = [],
  routes = [],
  selectedRouteId,
  orderedStopIds,
  previewGeometry,
  alternativeGeometry,
  geofences = [],
  liveVehicles = [],
  selectedVehicleId,
  onSelectVehicle,
  onSelectStation,
  incidents = [],
  playbackTrace = [],
  playbackPosition,
  showControls = true,
  showSearch = true,
  showLegend = true,
  showVehicles,
  followBuses = false,
  fitBoundsSignal = 0,
  fitLeftPadding = 48,
  topBarLeft,
}: GoDropMapProps) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const mapboxLibRef = useRef<typeof mapboxgl | null>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const styleLoadedRef = useRef(false)
  const hasAutoFitRef = useRef(false)
  const pickerMarkerRef = useRef<mapboxgl.Marker | null>(null)
  const vehicleMarkersRef = useRef<Map<string, mapboxgl.Marker>>(new Map())
  const staticMarkersRef = useRef<mapboxgl.Marker[]>([])
  const playbackMarkerRef = useRef<mapboxgl.Marker | null>(null)

  const onSelectPointRef = useRef(onSelectPoint)
  const onSelectVehicleRef = useRef(onSelectVehicle)
  const onSelectStationRef = useRef(onSelectStation)
  onSelectPointRef.current = onSelectPoint
  onSelectVehicleRef.current = onSelectVehicle
  onSelectStationRef.current = onSelectStation

  const searchId = useId()
  const [styleMode, setStyleMode] = useState<MapStyleMode>('streets')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<MapSearchResult[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [mapReady, setMapReady] = useState(false)
  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [is3DPitch, setIs3DPitch] = useState(false)
  const [legendOpen, setLegendOpen] = useState(false)

  const [showRoutesLayer, setShowRoutesLayer] = useState(true)
  const [showStationsLayer, setShowStationsLayer] = useState(true)
  const [showGeofencesLayer, setShowGeofencesLayer] = useState(true)
  const [showVehiclesLayer, setShowVehiclesLayer] = useState(true)
  const effectiveShowVehicles = showVehicles ?? showVehiclesLayer

  const [inspectedVehicleId, setInspectedVehicleId] = useState<string | null>(null)
  const [inspectedStationId, setInspectedStationId] = useState<string | null>(null)
  const [dismissedVehicleId, setDismissedVehicleId] = useState<string | null>(null)
  const prevSelectedVehicleIdRef = useRef(selectedVehicleId)

  useEffect(() => {
    if (prevSelectedVehicleIdRef.current !== selectedVehicleId) {
      prevSelectedVehicleIdRef.current = selectedVehicleId
      setDismissedVehicleId(null)
    }
  }, [selectedVehicleId])

  const activeVehiclePopupId =
    inspectedVehicleId ??
    (!inspectedStationId &&
    selectedVehicleId &&
    selectedVehicleId !== dismissedVehicleId
      ? selectedVehicleId
      : null)

  const inspectedVehicle = useMemo(
    () =>
      activeVehiclePopupId
        ? liveVehicles.find(v => v.vehicle.id === activeVehiclePopupId) || null
        : null,
    [liveVehicles, activeVehiclePopupId],
  )
  const inspectedStation = useMemo(
    () => stations.find(s => s.id === inspectedStationId) || null,
    [stations, inspectedStationId],
  )
  const activeStopSequence = useMemo(() => {
    if (orderedStopIds?.length) return orderedStopIds
    const route = selectedRouteId ? routes.find(r => r.id === selectedRouteId) : routes[0]
    return route?.orderedStationIds || []
  }, [orderedStopIds, selectedRouteId, routes])

  const defaultCenter: [number, number] = useMemo(() => {
    if (initialPoint) return [initialPoint.longitude, initialPoint.latitude]
    const activeLoc = liveVehicles.find(v => v.latestLocation)?.latestLocation
    if (activeLoc) return [activeLoc.longitude, activeLoc.latitude]
    if (campuses[0]) return [campuses[0].longitude, campuses[0].latitude]
    if (stations[0]) return [stations[0].longitude, stations[0].latitude]
    return [39.2328, -6.7697]
  }, [initialPoint, liveVehicles, campuses, stations])

  function placePickerMarker(
    mb: typeof mapboxgl,
    map: mapboxgl.Map,
    lngLat: [number, number],
  ) {
    if (pickerMarkerRef.current) {
      pickerMarkerRef.current.setLngLat(lngLat)
      return
    }
    const el = document.createElement('div')
    el.className = 'mapbox-pin-marker'
    el.title = selectable ? 'Selected location (drag to adjust)' : pointLabel
    el.innerHTML = '<span></span>'

    const marker = new mb.Marker({ element: el, draggable: selectable })
      .setLngLat(lngLat)
      .addTo(map)

    if (selectable) {
      marker.on('dragend', () => {
        const pt = marker.getLngLat()
        onSelectPointRef.current?.({ latitude: pt.lat, longitude: pt.lng })
      })
    }
    pickerMarkerRef.current = marker
  }

  // 1. Dynamically load Mapbox GL JS on client & initialize once
  useEffect(() => {
    let cancelled = false
    let map: mapboxgl.Map | null = null

    async function init() {
      if (!containerRef.current) return
      try {
        const mod = await import('mapbox-gl')
        const mb = mod.default || (mod as unknown as typeof mapboxgl)
        if (cancelled || !containerRef.current) return

        mapboxLibRef.current = mb
        if (MAPBOX_PUBLIC_TOKEN) {
          mb.accessToken = MAPBOX_PUBLIC_TOKEN
        }

        map = new mb.Map({
          container: containerRef.current,
          style: getStyleSpec(styleMode),
          center: defaultCenter,
          zoom: initialPoint ? 14 : 11.4,
          attributionControl: true,
          testMode: !MAPBOX_PUBLIC_TOKEN,
        })

        mapRef.current = map
        styleLoadedRef.current = false
        try {
          map.addControl(new mb.ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-right')
        } catch {
          // Ignore scale control errors in testMode
        }

        const ensureSourcesAndLayers = () => {
          if (!map) return
          try {
            styleLoadedRef.current = true
            if (!map.getSource('geofences-source')) {
            map.addSource('geofences-source', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            })
            map.addLayer({
              id: 'geofences-fill',
              type: 'fill',
              source: 'geofences-source',
              paint: {
                'fill-color': [
                  'match',
                  ['get', 'targetType'],
                  'CAMPUS',
                  '#177e70',
                  'EMERGENCY',
                  '#dc2626',
                  '#2563eb',
                ],
                'fill-opacity': 0.12,
              },
            })
            map.addLayer({
              id: 'geofences-outline',
              type: 'line',
              source: 'geofences-source',
              paint: {
                'line-color': [
                  'match',
                  ['get', 'targetType'],
                  'CAMPUS',
                  '#177e70',
                  'EMERGENCY',
                  '#dc2626',
                  '#2563eb',
                ],
                'line-width': 1.5,
                'line-dasharray': [3, 2],
              },
            })
          }

          if (!map.getSource('routes-source')) {
            map.addSource('routes-source', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            })
            map.addLayer({
              id: 'routes-line',
              type: 'line',
              source: 'routes-source',
              layout: { 'line-join': 'round', 'line-cap': 'round' },
              paint: {
                'line-color': ['case', ['get', 'selected'], '#177e70', '#6d817c'],
                'line-width': ['case', ['get', 'selected'], 5, 3],
                'line-opacity': ['case', ['get', 'selected'], 0.92, 0.5],
              },
            })
          }

          if (!map.getSource('alt-route-source')) {
            map.addSource('alt-route-source', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            })
            map.addLayer({
              id: 'alt-route-line',
              type: 'line',
              source: 'alt-route-source',
              layout: { 'line-join': 'round', 'line-cap': 'round' },
              paint: {
                'line-color': '#d97706',
                'line-width': 3.5,
                'line-dasharray': [2, 2],
              },
            })
          }

          if (!map.getSource('playback-trace-source')) {
            map.addSource('playback-trace-source', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            })
            map.addLayer({
              id: 'playback-trace-line',
              type: 'line',
              source: 'playback-trace-source',
              layout: { 'line-join': 'round', 'line-cap': 'round' },
              paint: {
                'line-color': '#0f766e',
                'line-width': 4,
              },
            })
          }

            setMapReady(v => !v)
          } catch (err) {
            console.warn('[GoDrop] Mapbox layer setup warning:', err)
          }
        }

        map.on('style.load', ensureSourcesAndLayers)
        map.on('load', () => {
          if (!styleLoadedRef.current) ensureSourcesAndLayers()
        })
        map.on('error', () => {
          // Non-fatal style/tile warning; keep interactive canvas alive
        })

        if (selectable) {
          map.on('click', (event: mapboxgl.MapMouseEvent) => {
            if (!map) return
            const lng = event.lngLat.lng
            const lat = event.lngLat.lat
            placePickerMarker(mb, map, [lng, lat])
            onSelectPointRef.current?.({
              latitude: lat,
              longitude: lng,
            })
          })
        }

        if (initialPoint) {
          placePickerMarker(mb, map, [initialPoint.longitude, initialPoint.latitude])
        }
      } catch (err) {
        console.warn('[GoDrop] Mapbox GL initialization fallback:', err)
        if (!cancelled) setWebglUnavailable(true)
      }
    }

    void init()

    return () => {
      cancelled = true
      vehicleMarkersRef.current.forEach(m => m.remove())
      vehicleMarkersRef.current.clear()
      staticMarkersRef.current.forEach(m => m.remove())
      staticMarkersRef.current = []
      pickerMarkerRef.current?.remove()
      pickerMarkerRef.current = null
      playbackMarkerRef.current?.remove()
      playbackMarkerRef.current = null
      map?.remove()
      mapRef.current = null
      styleLoadedRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectable])

  useEffect(() => {
    const map = mapRef.current
    const mapboxgl = mapboxLibRef.current
    if (!map || !mapboxgl || !initialPoint) return
    placePickerMarker(mapboxgl, map, [initialPoint.longitude, initialPoint.latitude])
    map.flyTo({ center: [initialPoint.longitude, initialPoint.latitude], zoom: 14, essential: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPoint?.latitude, initialPoint?.longitude])

  function handleStyleChange(nextMode: MapStyleMode) {
    setStyleMode(nextMode)
    const map = mapRef.current
    if (!map) return
    styleLoadedRef.current = false
    map.setStyle(getStyleSpec(nextMode))
  }

  // 2. Sync GeoJSON layers
  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleLoadedRef.current) return

    const gfSource = map.getSource('geofences-source') as mapboxgl.GeoJSONSource | undefined
    if (gfSource) {
      const features = showGeofencesLayer
        ? geofences
            .filter(g => g.status === 'Active')
            .map(g => ({
              type: 'Feature' as const,
              properties: { id: g.id, name: g.name, targetType: g.targetType },
              geometry: circlePolygonGeoJson(g.latitude, g.longitude, g.radiusMeters),
            }))
        : []
      gfSource.setData({ type: 'FeatureCollection', features })
    }

    const routesSource = map.getSource('routes-source') as mapboxgl.GeoJSONSource | undefined
    if (routesSource) {
      const features: GeoJSON.Feature[] = []
      if (showRoutesLayer) {
        for (const r of routes) {
          if (!r.geometry?.coordinates?.length) continue
          features.push({
            type: 'Feature',
            properties: {
              id: r.id,
              name: r.name,
              selected: selectedRouteId ? r.id === selectedRouteId : true,
            },
            geometry: r.geometry,
          })
        }
        if (previewGeometry?.coordinates?.length) {
          features.push({
            type: 'Feature',
            properties: { id: 'preview', name: 'Route Preview', selected: true },
            geometry: previewGeometry,
          })
        }
      }
      routesSource.setData({ type: 'FeatureCollection', features })
    }

    const altSource = map.getSource('alt-route-source') as mapboxgl.GeoJSONSource | undefined
    if (altSource) {
      const features: GeoJSON.Feature[] =
        showRoutesLayer && alternativeGeometry?.coordinates?.length
          ? [
              {
                type: 'Feature',
                properties: { name: 'Proposed optimised route' },
                geometry: alternativeGeometry,
              },
            ]
          : []
      altSource.setData({ type: 'FeatureCollection', features })
    }

    const playbackSource = map.getSource('playback-trace-source') as mapboxgl.GeoJSONSource | undefined
    if (playbackSource) {
      const features: GeoJSON.Feature[] =
        playbackTrace.length > 1
          ? [
              {
                type: 'Feature',
                properties: { name: 'Recorded GPS trace' },
                geometry: { type: 'LineString', coordinates: playbackTrace },
              },
            ]
          : []
      playbackSource.setData({ type: 'FeatureCollection', features })
    }
  }, [
    mapReady,
    geofences,
    routes,
    selectedRouteId,
    previewGeometry,
    alternativeGeometry,
    playbackTrace,
    showGeofencesLayer,
    showRoutesLayer,
  ])

  // 3. Sync static markers
  useEffect(() => {
    const map = mapRef.current
    const mapboxgl = mapboxLibRef.current
    if (!map || !mapboxgl) return

    staticMarkersRef.current.forEach(m => m.remove())
    staticMarkersRef.current = []

    if (showStationsLayer) {
      for (const campus of campuses) {
        const el = document.createElement('button')
        el.type = 'button'
        el.className = 'mapbox-campus-marker'
        el.setAttribute('aria-label', `School campus: ${campus.name}`)
        el.innerHTML = `<span class="mapbox-marker-badge">SCHOOL</span><span class="mapbox-marker-text">${campus.name.split('—')[0].trim()}</span>`
        const marker = new mapboxgl.Marker({ element: el })
          .setLngLat([campus.longitude, campus.latitude])
          .addTo(map)
        staticMarkersRef.current.push(marker)
      }

      for (const station of stations) {
        const stopOrder = activeStopSequence.indexOf(station.id)
        const typeKey =
          station.stationType === 'PICKUP'
            ? 'pickup'
            : station.stationType === 'DROPOFF'
              ? 'dropoff'
              : station.stationType === 'BOTH'
                ? 'both'
                : 'other'
        const typeShort =
          station.stationType === 'PICKUP'
            ? 'P'
            : station.stationType === 'DROPOFF'
              ? 'D'
              : station.stationType === 'BOTH'
                ? 'B'
                : ''
        const el = document.createElement('button')
        el.type = 'button'
        el.className = `mapbox-station-marker type-${typeKey} ${inspectedStationId === station.id ? 'is-selected' : ''}`
        el.setAttribute('aria-label', `Station ${station.name}`)
        el.innerHTML = `<span class="mapbox-station-dot type-${typeKey}">${stopOrder >= 0 ? stopOrder + 1 : typeShort}</span><span class="mapbox-station-label">${station.name}${typeShort ? ` · ${typeShort}` : ''}</span>`
        el.onclick = e => {
          e.stopPropagation()
          setInspectedStationId(station.id)
          setInspectedVehicleId(null)
          onSelectStationRef.current?.(station.id)
        }
        const marker = new mapboxgl.Marker({ element: el })
          .setLngLat([station.longitude, station.latitude])
          .addTo(map)
        staticMarkersRef.current.push(marker)
      }
    }

    for (const incident of incidents.filter(i => i.status !== 'Resolved' && i.latitude && i.longitude)) {
      const el = document.createElement('div')
      el.className = 'mapbox-incident-marker'
      el.title = `${incident.incidentType}: ${incident.title}`
      el.innerHTML = `<span>!</span>`
      const marker = new mapboxgl.Marker({ element: el })
        .setLngLat([incident.longitude!, incident.latitude!])
        .addTo(map)
      staticMarkersRef.current.push(marker)
    }
  }, [mapReady, campuses, stations, incidents, showStationsLayer, activeStopSequence, inspectedStationId])

  // 4. Smooth in-place vehicle marker updates
  useEffect(() => {
    const map = mapRef.current
    const mapboxgl = mapboxLibRef.current
    if (!map || !mapboxgl) return

    const activeIds = new Set<string>()

    if (effectiveShowVehicles) {
      for (const lv of liveVehicles) {
        if (!lv.latestLocation) continue
        const id = lv.vehicle.id
        activeIds.add(id)
        const lngLat: [number, number] = [
          lv.latestLocation.longitude,
          lv.latestLocation.latitude,
        ]
        const existing = vehicleMarkersRef.current.get(id)
        const freshnessClass =
          lv.activeIncident
            ? 'is-incident'
            : lv.freshness.status === 'LIVE'
              ? 'is-live'
              : lv.freshness.status === 'DELAYED'
                ? 'is-delayed'
                : 'is-offline'

        if (existing) {
          existing.setLngLat(lngLat)
          const el = existing.getElement()
          el.className = `mapbox-vehicle-marker ${freshnessClass} ${selectedVehicleId === id || inspectedVehicleId === id ? 'is-selected' : ''}`
          const statusEl = el.querySelector('.mapbox-vehicle-sub')
          if (statusEl) {
            statusEl.textContent = `${lv.freshness.status} · ${lv.onBoardCount}/${lv.assignedCount} onboard`
          }
        } else {
          const el = document.createElement('button')
          el.type = 'button'
          el.className = `mapbox-vehicle-marker ${freshnessClass}`
          el.setAttribute(
            'aria-label',
            `Vehicle ${lv.vehicle.registrationNumber}, ${lv.freshness.status}`,
          )
          el.innerHTML = `
            <span class="mapbox-vehicle-dot"></span>
            <span class="mapbox-vehicle-meta">
              <strong>${lv.vehicle.registrationNumber}</strong>
              <span class="mapbox-vehicle-sub">${lv.freshness.status} · ${lv.onBoardCount}/${lv.assignedCount} onboard</span>
            </span>
          `
          el.onclick = e => {
            e.stopPropagation()
            setDismissedVehicleId(null)
            setInspectedVehicleId(id)
            setInspectedStationId(null)
            onSelectVehicleRef.current?.(id)
            map.flyTo({ center: lngLat, zoom: Math.max(map.getZoom(), 13.5), essential: true })
          }
          const marker = new mapboxgl.Marker({ element: el }).setLngLat(lngLat).addTo(map)
          vehicleMarkersRef.current.set(id, marker)
        }
      }
    }

    vehicleMarkersRef.current.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        marker.remove()
        vehicleMarkersRef.current.delete(id)
      }
    })
  }, [mapReady, liveVehicles, effectiveShowVehicles, selectedVehicleId, inspectedVehicleId])

  // 4b. Follow active/selected buses when enabled
  useEffect(() => {
    const map = mapRef.current
    const mapboxgl = mapboxLibRef.current
    if (!map || !mapboxgl || !followBuses) return
    const targetVehicles = liveVehicles.filter(lv => lv.latestLocation)
    if (!targetVehicles.length) return
    const focused = targetVehicles.find(v => v.vehicle.id === (selectedVehicleId || inspectedVehicleId))
    if (focused?.latestLocation && targetVehicles.length === 1) {
      map.easeTo({
        center: [focused.latestLocation.longitude, focused.latestLocation.latitude],
        zoom: Math.max(map.getZoom(), 13.2),
        duration: 600,
      })
      return
    }
    if (targetVehicles.length === 1 && targetVehicles[0].latestLocation) {
      map.easeTo({
        center: [targetVehicles[0].latestLocation.longitude, targetVehicles[0].latestLocation.latitude],
        zoom: Math.max(map.getZoom(), 13.2),
        duration: 600,
      })
      return
    }
    const bounds = new mapboxgl.LngLatBounds()
    targetVehicles.forEach(v => {
      if (v.latestLocation) bounds.extend([v.latestLocation.longitude, v.latestLocation.latitude])
    })
    map.fitBounds(bounds, {
      padding: { top: 56, bottom: 56, left: fitLeftPadding, right: 56 },
      maxZoom: 14,
      duration: 600,
    })
  }, [followBuses, liveVehicles, selectedVehicleId, inspectedVehicleId, mapReady, fitLeftPadding])

  // 5. Playback position marker
  useEffect(() => {
    const map = mapRef.current
    const mapboxgl = mapboxLibRef.current
    if (!map || !mapboxgl) return
    if (!playbackPosition) {
      playbackMarkerRef.current?.remove()
      playbackMarkerRef.current = null
      return
    }
    const lngLat: [number, number] = [playbackPosition.longitude, playbackPosition.latitude]
    if (playbackMarkerRef.current) {
      playbackMarkerRef.current.setLngLat(lngLat)
    } else {
      const el = document.createElement('div')
      el.className = 'mapbox-vehicle-marker is-live is-selected'
      el.innerHTML = `
        <span class="mapbox-vehicle-dot"></span>
        <span class="mapbox-vehicle-meta">
          <strong>${playbackPosition.label || 'Replay Bus'}</strong>
          <span class="mapbox-vehicle-sub">HISTORICAL PLAYBACK</span>
        </span>
      `
      playbackMarkerRef.current = new mapboxgl.Marker({ element: el }).setLngLat(lngLat).addTo(map)
    }
  }, [mapReady, playbackPosition])

  // 6. Debounced place search
  useEffect(() => {
    if (!query.trim()) {
      setResults([])
      setSearchError('')
      return
    }
    const timer = setTimeout(() => {
      void runSearch(query)
    }, 350)
    return () => clearTimeout(timer)
  }, [query])

  async function runSearch(q: string) {
    setSearchLoading(true)
    setSearchError('')
    try {
      const res = await fetch(`/api/v1/search?q=${encodeURIComponent(q.trim())}`)
      if (!res.ok) throw new Error('Location search failed.')
      const json = await res.json()
      const matches: MapSearchResult[] = json.results || []
      setResults(matches)
      if (!matches.length) {
        setSearchError('No matching stations or Mapbox places found.')
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search unavailable.')
    } finally {
      setSearchLoading(false)
    }
  }

  function chooseResult(result: MapSearchResult) {
    const map = mapRef.current
    const mapboxgl = mapboxLibRef.current
    if (map) {
      map.flyTo({ center: [result.longitude, result.latitude], zoom: 14.5, essential: true })
      if (selectable && mapboxgl) {
        placePickerMarker(mapboxgl, map, [result.longitude, result.latitude])
      }
    }
    if (selectable) {
      onSelectPointRef.current?.({
        latitude: result.latitude,
        longitude: result.longitude,
        address: result.name,
      })
    }
    setQuery(result.name)
    setResults([])
  }

  function fitAllBounds(duration = 600) {
    const map = mapRef.current
    const mapboxgl = mapboxLibRef.current
    if (!map || !mapboxgl) return
    const bounds = new mapboxgl.LngLatBounds()
    let hasPoints = false

    campuses.forEach(c => {
      bounds.extend([c.longitude, c.latitude])
      hasPoints = true
    })
    stations.forEach(s => {
      bounds.extend([s.longitude, s.latitude])
      hasPoints = true
    })
    liveVehicles.forEach(v => {
      if (v.latestLocation) {
        bounds.extend([v.latestLocation.longitude, v.latestLocation.latitude])
        hasPoints = true
      }
    })
    if (initialPoint) {
      bounds.extend([initialPoint.longitude, initialPoint.latitude])
      hasPoints = true
    }
    if (selectedRouteId) {
      const sel = routes.find(r => r.id === selectedRouteId)
      sel?.geometry?.coordinates?.forEach(c => {
        bounds.extend(c)
        hasPoints = true
      })
    }

    if (hasPoints) {
      map.fitBounds(bounds, {
        padding: { top: 48, bottom: 52, left: fitLeftPadding, right: 48 },
        maxZoom: 14.5,
        duration,
      })
    }
  }

  useEffect(() => {
    if (!styleLoadedRef.current || hasAutoFitRef.current) return
    if (initialPoint || playbackPosition) {
      hasAutoFitRef.current = true
      return
    }
    if (campuses.length || stations.length || liveVehicles.some(v => v.latestLocation)) {
      hasAutoFitRef.current = true
      fitAllBounds(0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady])

  useEffect(() => {
    if (fitBoundsSignal > 0) {
      fitAllBounds(600)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitBoundsSignal])

  function togglePitch() {
    const map = mapRef.current
    if (!map) return
    const next = !is3DPitch
    setIs3DPitch(next)
    map.easeTo({ pitch: next ? 45 : 0, duration: 450 })
  }

  function centerOnUserLocation() {
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(pos => {
      const map = mapRef.current
      const mapboxgl = mapboxLibRef.current
      if (!map) return
      const lngLat: [number, number] = [pos.coords.longitude, pos.coords.latitude]
      map.flyTo({ center: lngLat, zoom: 14.5, essential: true })
      if (selectable && mapboxgl) {
        placePickerMarker(mapboxgl, map, lngLat)
        onSelectPointRef.current?.({ latitude: pos.coords.latitude, longitude: pos.coords.longitude })
      }
    })
  }

  function toggleFullscreen() {
    const el = wrapperRef.current
    if (!el) return
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.()
      setIsFullscreen(true)
    } else {
      void document.exitFullscreen?.()
      setIsFullscreen(false)
    }
  }

  return (
    <div
      ref={wrapperRef}
      className={`mapbox-wrapper ${compact ? 'compact-map' : ''} ${heightClass || ''}`}
    >
      {(topBarLeft || showSearch || showControls) && (
        <div className="map-top-bar">
          <div className="map-top-left">
            {topBarLeft}
            {showSearch && (
              <div className="map-search-wrap">
                <div className="map-search">
                  <label className="sr-only" htmlFor={searchId}>
                    Search stations, schools, or Mapbox places
                  </label>
                  <Search size={16} />
                  <input
                    id={searchId}
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search schools, stations, or addresses"
                  />
                  <button
                    type="button"
                    onClick={() => void runSearch(query)}
                    disabled={searchLoading || !query.trim()}
                  >
                    {searchLoading ? '…' : 'Search'}
                  </button>
                </div>

                {results.length > 0 && (
                  <ul className="map-results">
                    {results.map(r => (
                      <li key={r.id}>
                        <button type="button" onClick={() => chooseResult(r)}>
                          <span>{r.name}</span>
                          {r.source === 'central-db' && (
                            <small className="map-result-tag">Central DB</small>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {showControls && (
            <div className="map-toolbar" aria-label="Map controls">
              <div className="map-style-group" role="group" aria-label="Map style">
                <button
                  type="button"
                  className={styleMode === 'streets' ? 'active' : ''}
                  onClick={() => handleStyleChange('streets')}
                >
                  Streets
                </button>
                <button
                  type="button"
                  className={styleMode === 'satellite' ? 'active' : ''}
                  onClick={() => handleStyleChange('satellite')}
                >
                  Satellite
                </button>
                <button
                  type="button"
                  className={styleMode === 'satellite-streets' ? 'active' : ''}
                  onClick={() => handleStyleChange('satellite-streets')}
                >
                  Hybrid
                </button>
              </div>

              <div className="map-icon-controls">
                <button
                  type="button"
                  title="Zoom in"
                  aria-label="Zoom in"
                  onClick={() => mapRef.current?.zoomIn()}
                >
                  <Plus size={15} />
                </button>
                <button
                  type="button"
                  title="Zoom out"
                  aria-label="Zoom out"
                  onClick={() => mapRef.current?.zoomOut()}
                >
                  <Minus size={15} />
                </button>
                <button
                  type="button"
                  title="Fit all map objects"
                  aria-label="Recenter map"
                  onClick={() => fitAllBounds(600)}
                >
                  <Compass size={15} />
                </button>
                <button
                  type="button"
                  title="Use current device GPS"
                  aria-label="Current location"
                  onClick={centerOnUserLocation}
                >
                  <LocateFixed size={15} />
                </button>
                <button
                  type="button"
                  title="Toggle 3D tilt view"
                  aria-label="Toggle 3D view"
                  className={is3DPitch ? 'active-icon-btn' : ''}
                  onClick={togglePitch}
                >
                  <span className="map-3d-badge">{is3DPitch ? '3D' : '2D'}</span>
                </button>
                <button
                  type="button"
                  title="Toggle legend and layers"
                  aria-label="Toggle layers and legend"
                  onClick={() => setLegendOpen(v => !v)}
                >
                  <Layers size={15} />
                </button>
                <button
                  type="button"
                  title="Toggle fullscreen"
                  aria-label="Toggle fullscreen"
                  onClick={toggleFullscreen}
                >
                  {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="map-canvas-stage">
        {legendOpen && showLegend && (
        <div className="map-layer-drawer">
          <div className="map-layer-toggles">
            <strong>Layers</strong>
            <label>
              <input
                type="checkbox"
                checked={effectiveShowVehicles}
                onChange={e => setShowVehiclesLayer(e.target.checked)}
                disabled={showVehicles !== undefined}
              />
              Vehicles
            </label>
            <label>
              <input
                type="checkbox"
                checked={showRoutesLayer}
                onChange={e => setShowRoutesLayer(e.target.checked)}
              />
              Routes
            </label>
            <label>
              <input
                type="checkbox"
                checked={showStationsLayer}
                onChange={e => setShowStationsLayer(e.target.checked)}
              />
              Stations &amp; campuses
            </label>
            <label>
              <input
                type="checkbox"
                checked={showGeofencesLayer}
                onChange={e => setShowGeofencesLayer(e.target.checked)}
              />
              Geofences
            </label>
          </div>
          <div className="map-legend-items">
            <span><i className="legend-swatch live" /> Live bus</span>
            <span><i className="legend-swatch delayed" /> Delayed GPS</span>
            <span><i className="legend-swatch pickup" /> Pickup station</span>
            <span><i className="legend-swatch station" /> Drop-off station</span>
            <span><i className="legend-swatch both" /> Both (P/D)</span>
            <span><i className="legend-swatch campus" /> School geofence</span>
            <span><i className="legend-swatch incident" /> Incident</span>
          </div>
        </div>
      )}

      {inspectedVehicle && mode !== 'picker' && (
        <div className="map-vehicle-popup" role="dialog" aria-label="Vehicle tracking details">
          <div className="map-vehicle-popup-head">
            <div>
              <strong>{inspectedVehicle.vehicle.registrationNumber}</strong>
              <span>{inspectedVehicle.trip?.name || 'Standby vehicle'}</span>
            </div>
            <button
              type="button"
              aria-label="Close vehicle popup"
              onClick={() => {
                setDismissedVehicleId(inspectedVehicle.vehicle.id)
                setInspectedVehicleId(null)
              }}
            >
              ×
            </button>
          </div>
          <div className="map-vehicle-popup-grid">
            <div><small>Freshness</small><span>{inspectedVehicle.freshness.label}</span></div>
            <div><small>Students on board</small><span>{inspectedVehicle.onBoardCount} / {inspectedVehicle.assignedCount} assigned</span></div>
            <div><small>Driver</small><span>{inspectedVehicle.driver?.name || 'Unassigned'}</span></div>
            <div><small>Matron / Patron</small><span>{inspectedVehicle.matron?.name || 'Unassigned'}</span></div>
            <div><small>Next station</small><span>{inspectedVehicle.nextStation?.name || 'School Campus'}</span></div>
            <div><small>Est. arrival</small><span>{inspectedVehicle.etaSeconds != null ? formatDuration(inspectedVehicle.etaSeconds) : '—'}</span></div>
            <div><small>Speed</small><span>{inspectedVehicle.latestLocation ? `${inspectedVehicle.latestLocation.speedKmh} km/h` : '—'}</span></div>
            <div><small>Route status</small><span>{inspectedVehicle.trip?.deviationStatus || 'On route'} ({formatDistance(inspectedVehicle.trip?.deviationDistanceMeters || 0)} offset)</span></div>
          </div>
          {inspectedVehicle.activeIncident && (
            <div className="map-popup-alert">
              <ShieldAlert size={14} /> {inspectedVehicle.activeIncident.incidentType}: {inspectedVehicle.activeIncident.title}
            </div>
          )}
        </div>
      )}

      {inspectedStation && !inspectedVehicle && mode !== 'picker' && (
        <div className="map-vehicle-popup" role="dialog" aria-label="Station details">
          <div className="map-vehicle-popup-head">
            <div>
              <strong>{inspectedStation.name}</strong>
              <span>{inspectedStation.code} · {inspectedStation.stationType}</span>
            </div>
            <button
              type="button"
              aria-label="Close station popup"
              onClick={() => setInspectedStationId(null)}
            >
              ×
            </button>
          </div>
          <div className="map-vehicle-popup-grid">
            <div><small>Address</small><span>{inspectedStation.address || '—'}</span></div>
            <div><small>Geofence radius</small><span>{inspectedStation.geofenceRadius} m</span></div>
          </div>
          {inspectedStation.safetyInstructions && (
            <p className="map-station-note">{inspectedStation.safetyInstructions}</p>
          )}
        </div>
      )}

      {webglUnavailable ? (
        <div className="mapbox-canvas mapbox-webgl-fallback" role="region" aria-label="Geographic vector fallback">
          <div className="map-grid" />
          <div className="map-message">
            <strong>Geographic Overview Active</strong>
            <p>
              WebGL is disabled in this browser context. {stations.length} stations, {routes.length} routes, and {liveVehicles.filter(v => v.latestLocation).length} live vehicles remain active in the central database.
            </p>
          </div>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="mapbox-canvas"
          aria-label={
            selectable
              ? 'Mapbox map. Search or click on the map to select coordinates.'
              : 'Mapbox transport operations map.'
          }
        />
      )}
      </div>

      {searchError && (
        <p className="map-feedback" role="status">
          {searchError}
        </p>
      )}

      <div className="map-caption">
        <span>
          {selectable
            ? 'Search Mapbox, click the map, or drag the marker to set coordinates.'
            : `Mapbox GL JS · ${MAPBOX_PUBLIC_TOKEN ? 'Mapbox Streets/Satellite active' : 'Local vector canvas (add NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN for Mapbox tiles)'}`}
        </span>
        {!MAPBOX_PUBLIC_TOKEN && (
          <span className="map-token-pill">Token optional in preview</span>
        )}
      </div>
    </div>
  )
}
