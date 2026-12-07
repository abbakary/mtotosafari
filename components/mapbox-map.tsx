
'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type * as Leaflet from 'leaflet'
import { Search } from 'lucide-react'

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || ''

type Point = {
  longitude: number
  latitude: number
  address?: string
}

type Result = {
  id: string
  name: string
  longitude: number
  latitude: number
}

export function MapboxMap({
  selectable = false,
  onSelect,
  compact = false,
  initialPoint,
  pointLabel = 'Illustrative vehicle location',
}: {
  selectable?: boolean
  onSelect?: (point: Point) => void
  compact?: boolean
  initialPoint?: Point
  pointLabel?: string
}) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<Leaflet.Map | null>(null)
  const marker = useRef<Leaflet.Marker | null>(null)
  const leaflet = useRef<typeof Leaflet | null>(null)
  const selectRef = useRef(onSelect)
  const startingPoint = useRef(initialPoint)

  const searchId = useId()

  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Result[]>([])
  const [searchError, setSearchError] = useState('')
  const [mapError, setMapError] = useState('')
  const [loading, setLoading] = useState(false)

  selectRef.current = onSelect

  useEffect(() => {
    if (!MAPBOX_TOKEN) {
      setMapError('Mapbox public token is missing. Configure NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN.')
      return
    }

    let cancelled = false
    let instance: Leaflet.Map | null = null

    void import('leaflet')
      .then(L => {
        if (cancelled || !container.current) return

        leaflet.current = L

        const initial = startingPoint.current

        const center: Leaflet.LatLngExpression = initial
          ? [initial.latitude, initial.longitude]
          : [-6.76, 39.24]

        instance = L.map(container.current, {
          zoomControl: false,
        }).setView(center, initial ? 15 : 10)

        map.current = instance

        L.control.zoom({ position: 'topright' }).addTo(instance)

        const tiles = L.tileLayer(
          `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/256/{z}/{x}/{y}?access_token=${MAPBOX_TOKEN}`,
          {
            maxZoom: 19,
            attribution:
              '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          },
        ).addTo(instance)

        tiles.on('tileerror', () => {
          setMapError(
            'Map tiles could not load. Check your connection and Mapbox token URL restrictions.',
          )
        })

        tiles.on('load', () => setMapError(''))

        const icon = L.divIcon({
          className: 'map-location-marker',
          html: '<span></span>',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        })

        const placeMarker = (latlng: Leaflet.LatLngExpression) => {
          if (marker.current) {
            marker.current.setLatLng(latlng)
          } else {
            marker.current = L.marker(latlng, {
              icon,
              draggable: selectable,
              keyboard: true,
              title: selectable
                ? 'Selected location, draggable'
                : pointLabel,
            }).addTo(instance!)

            if (selectable) {
              marker.current.on('dragend', () => {
                const point = marker.current?.getLatLng()

                if (point) {
                  selectRef.current?.({
                    latitude: point.lat,
                    longitude: point.lng,
                  })
                }
              })
            }
          }
        }

        if (initial) {
          placeMarker(center)
        } else if (!selectable) {
          placeMarker([-6.7697, 39.2328])
        }

        if (selectable) {
          instance.on('click', event => {
            placeMarker(event.latlng)

            selectRef.current?.({
              latitude: event.latlng.lat,
              longitude: event.latlng.lng,
            })
          })
        }

        requestAnimationFrame(() => instance?.invalidateSize())
      })
      .catch(() => {
        if (!cancelled) {
          setMapError(
            'The map could not be initialized. Please reload and try again.',
          )
        }
      })

    return () => {
      cancelled = true
      marker.current = null
      map.current = null
      leaflet.current = null
      instance?.remove()
    }
  }, [selectable, pointLabel])

  async function search(event: React.SyntheticEvent) {
    event.preventDefault()

    if (!query.trim()) return

    if (!MAPBOX_TOKEN) {
      setSearchError('Mapbox token is missing. Check your environment configuration.')
      return
    }

    setLoading(true)
    setSearchError('')
    setResults([])

    try {
      const url = new URL(
        'https://api.mapbox.com/search/geocode/v6/forward',
      )

      url.searchParams.set('q', query.trim())
      url.searchParams.set('access_token', MAPBOX_TOKEN)
      url.searchParams.set('limit', '5')

      const response = await fetch(url.toString())

      if (!response.ok) {
        throw new Error(
          'Search is unavailable. Check the Mapbox token and its allowed URLs.',
        )
      }

      const body = await response.json()

      const matches: Result[] = (body.features || []).map(
        (feature: {
          id: string
          geometry: { coordinates: number[] }
          properties: {
            full_address?: string
            name?: string
            place_formatted?: string
          }
        }) => ({
          id: feature.id,
          name:
            feature.properties.full_address ||
            [
              feature.properties.name,
              feature.properties.place_formatted,
            ]
              .filter(Boolean)
              .join(', '),
          longitude: feature.geometry.coordinates[0],
          latitude: feature.geometry.coordinates[1],
        }),
      )

      setResults(matches)

      if (!matches.length) {
        setSearchError('No places found. Try another search.')
      }
    } catch (error) {
      setSearchError(
        error instanceof Error
          ? error.message
          : 'Search is unavailable.',
      )
    } finally {
      setLoading(false)
    }
  }

  function choose(result: Result) {
    const latlng: Leaflet.LatLngExpression = [
      result.latitude,
      result.longitude,
    ]

    map.current?.setView(latlng, 15)

    if (selectable && map.current && leaflet.current) {
      if (marker.current) {
        marker.current.setLatLng(latlng)
      } else {
        const L = leaflet.current

        marker.current = L.marker(latlng, {
          icon: L.divIcon({
            className: 'map-location-marker',
            html: '<span></span>',
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          }),
          draggable: true,
          keyboard: true,
          title: 'Selected location, draggable',
        }).addTo(map.current)

        marker.current.on('dragend', () => {
          const point = marker.current?.getLatLng()

          if (point) {
            selectRef.current?.({
              latitude: point.lat,
              longitude: point.lng,
            })
          }
        })
      }
    }

    if (selectable) {
      selectRef.current?.({
        longitude: result.longitude,
        latitude: result.latitude,
        address: result.name,
      })
    }

    setQuery(result.name)
    setResults([])
  }

  return (
    <div className={`mapbox-wrapper ${compact ? 'compact-map' : ''}`}>
      <div className="map-search">
        <label className="sr-only" htmlFor={searchId}>
          Search Mapbox places
        </label>

        <Search size={17} />

        <input
          id={searchId}
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (
              e.key === 'Enter' &&
              !e.nativeEvent.isComposing &&
              e.keyCode !== 229
            ) {
              e.preventDefault()
              void search(e)
            }
          }}
          placeholder="Search for a place or address"
        />

        <button
          type="button"
          onClick={search}
          disabled={loading}
        >
          {loading ? 'Searching…' : 'Search'}
        </button>
      </div>

      {results.length > 0 && (
        <ul className="map-results">
          {results.map(result => (
            <li key={result.id}>
              <button
                type="button"
                onClick={() => choose(result)}
              >
                {result.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {searchError && (
        <p className="map-feedback" role="status">
          {searchError}
        </p>
      )}

      <div
        ref={container}
        className="mapbox-canvas"
        aria-label={
          selectable
            ? 'Mapbox map. Search for a place or click on the map to select coordinates.'
            : `Mapbox map: ${pointLabel}.`
        }
      />

      {mapError && (
        <p className="map-feedback" role="alert">
          {mapError}
        </p>
      )}

      <div className="map-caption">
        {selectable
          ? 'Search, click the map, or drag the marker to select a location.'
          : `Mapbox map · ${pointLabel}, not live GPS.`}
      </div>
    </div>
  )
}
