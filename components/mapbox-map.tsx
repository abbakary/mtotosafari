'use client'

import { GoDropMap } from './maps/go-drop-map'

type Point = {
  longitude: number
  latitude: number
  address?: string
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
  return (
    <GoDropMap
      mode={selectable ? 'picker' : 'command'}
      selectable={selectable}
      onSelectPoint={onSelect}
      compact={compact}
      initialPoint={initialPoint}
      pointLabel={pointLabel}
      showControls={!compact}
      showLegend={!compact}
    />
  )
}
