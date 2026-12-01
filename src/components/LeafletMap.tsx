import L from 'leaflet';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { riskCategoryColorHex } from './StatusIndicators.tsx';
import type { ZoneRiskAssessment } from '../shared/types.ts';

export interface MapMarkerItem {
  id: string;
  latitude: number;
  longitude: number;
  title: string;
  subtitle?: string;
  classification?: 'Observed' | 'Calculated' | 'Simulated';
  color: string;
  radius?: number;
  selected?: boolean;
  onClick?: () => void;
}

export interface MapPolylineItem {
  id: string;
  name: string;
  coordinates: [number, number][];
  color: string;
  weight?: number;
  dashed?: boolean;
  classification?: 'Observed' | 'Calculated' | 'Simulated';
  subtitle?: string;
}

interface LeafletMapProps {
  center: [number, number];
  zoom?: number;
  zones?: ZoneRiskAssessment[];
  corridors?: MapPolylineItem[];
  markers?: MapMarkerItem[];
  routeCoordinates?: [number, number][];
  selectedZoneId?: string;
  onSelectZone?: (zoneId: string) => void;
  heightClass?: string;
  ariaLabel?: string;
  showLegend?: boolean;
  darkOpsStyle?: boolean;
  regionLabel?: string;
}

export function LeafletMap({
  center,
  zoom = 11,
  zones = [],
  corridors = [],
  markers = [],
  routeCoordinates,
  selectedZoneId,
  onSelectZone,
  heightClass = 'h-[460px]',
  ariaLabel = 'Interactive RESQ ProofLoop Tamil Nadu geospatial map',
  showLegend = true,
  darkOpsStyle = true,
  regionLabel = 'OpenStreetMap',
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectZoneRef = useRef(onSelectZone);
  onSelectZoneRef.current = onSelectZone;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView(center, zoom, { animate: false });
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 1. Calculated vs Simulated Zone Overlays
    for (const za of zones) {
      const hex = riskCategoryColorHex(za.riskCategory);
      const isSelected = selectedZoneId === za.zone.id;
      const circle = L.circle([za.zone.latitude, za.zone.longitude], {
        radius: za.zone.radiusMeters,
        color: isSelected ? '#22D3EE' : za.isSimulated ? '#F5A623' : hex,
        weight: isSelected ? 3 : za.isSimulated ? 2.2 : 1.5,
        dashArray: za.isSimulated ? '6, 5' : undefined,
        fillColor: za.isSimulated ? '#F5A623' : hex,
        fillOpacity: za.isSimulated ? 0.24 : isSelected ? 0.25 : 0.14,
      });

      const popupEl = document.createElement('div');
      popupEl.className = 'text-xs space-y-1 max-w-[240px]';

      const tagEl = document.createElement('div');
      tagEl.className = `font-mono text-[10px] uppercase tracking-wider ${
        za.isSimulated ? 'text-[#F5A623]' : 'text-[#22D3EE]'
      }`;
      tagEl.textContent = za.isSimulated
        ? 'SIMULATED SCENARIO OVERLAY'
        : `CALCULATED (${za.zone.hazard === 'chennai-flood' ? 'FLOOD' : 'LANDSLIDE'})`;
      popupEl.appendChild(tagEl);

      const titleEl = document.createElement('div');
      titleEl.className = 'font-semibold text-[#E8EEF5] text-sm';
      titleEl.textContent = za.zone.name;
      popupEl.appendChild(titleEl);

      const scoreEl = document.createElement('div');
      scoreEl.className = 'text-slate-200 font-mono tabular-nums';
      scoreEl.textContent = `Hazard Score: ${za.compositeScore}/100 · ${za.riskCategory}`;
      popupEl.appendChild(scoreEl);

      const metaEl = document.createElement('div');
      metaEl.className = 'text-slate-400';
      metaEl.textContent = `Elev: ${za.zone.meanElevationM}m · Slope: ${za.zone.typicalSlopeDeg}°`;
      popupEl.appendChild(metaEl);

      circle.bindPopup(popupEl);
      circle.on('click', () => onSelectZoneRef.current?.(za.zone.id));
      circle.addTo(group);
    }

    // 2. Observed Corridors / Water Bodies & Simulated Road Closures
    for (const corr of corridors) {
      if (corr.coordinates.length < 2) continue;
      const poly = L.polyline(corr.coordinates, {
        color: corr.color,
        weight: corr.weight ?? 3.5,
        opacity: 0.92,
        dashArray: corr.dashed ? '8, 6' : undefined,
      });
      const popupEl = document.createElement('div');
      popupEl.className = 'text-xs space-y-1 max-w-[230px]';
      const tag = document.createElement('div');
      tag.className = `font-mono text-[10px] uppercase ${
        corr.classification === 'Simulated' ? 'text-[#F05D5E]' : 'text-[#36C99A]'
      }`;
      tag.textContent = corr.classification ?? 'Observed';
      popupEl.appendChild(tag);
      const t = document.createElement('div');
      t.className = 'font-semibold text-[#E8EEF5]';
      t.textContent = corr.name;
      popupEl.appendChild(t);
      if (corr.subtitle) {
        const s = document.createElement('div');
        s.className = 'text-slate-300';
        s.textContent = corr.subtitle;
        popupEl.appendChild(s);
      }
      poly.bindPopup(popupEl);
      poly.addTo(group);
    }

    // 3. OSRM Driving Route
    if (routeCoordinates && routeCoordinates.length > 1) {
      L.polyline(routeCoordinates, {
        color: '#22D3EE',
        weight: 4,
        opacity: 0.95,
        dashArray: '6, 6',
      }).addTo(group);
    }

    // 4. Observed Facilities & Historical Markers
    for (const marker of markers) {
      const circle = L.circleMarker([marker.latitude, marker.longitude], {
        radius: marker.selected ? (marker.radius ?? 7) + 3 : marker.radius ?? 6,
        color: marker.selected ? '#22D3EE' : '#0B1220',
        weight: marker.selected ? 2.5 : 1.5,
        fillColor: marker.color,
        fillOpacity: 0.95,
      });

      const popupEl = document.createElement('div');
      popupEl.className = 'text-xs space-y-1 max-w-[240px]';

      if (marker.classification) {
        const clsEl = document.createElement('div');
        clsEl.className = `font-mono text-[10px] uppercase tracking-wider ${
          marker.classification === 'Simulated' ? 'text-[#F5A623]' : 'text-[#36C99A]'
        }`;
        clsEl.textContent = marker.classification;
        popupEl.appendChild(clsEl);
      }

      const titleEl = document.createElement('div');
      titleEl.className = 'font-semibold text-[#E8EEF5]';
      titleEl.textContent = marker.title;
      popupEl.appendChild(titleEl);

      if (marker.subtitle) {
        const subEl = document.createElement('div');
        subEl.className = 'text-slate-300';
        subEl.textContent = marker.subtitle;
        popupEl.appendChild(subEl);
      }

      circle.bindPopup(popupEl);

      if (marker.onClick) {
        circle.on('click', () => marker.onClick?.());
      }

      circle.addTo(group);
    }
  }, [zones, corridors, markers, routeCoordinates, selectedZoneId]);

  return (
    <div className="relative w-full">
      <div
        ref={containerRef}
        role="region"
        aria-label={ariaLabel}
        className={`w-full ${heightClass} rounded-md border border-[#23354F] overflow-hidden z-0 ${
          darkOpsStyle ? 'leaflet-dark-ops' : ''
        }`}
      />

      {/* Custom Zoom & Reset Focus Controls */}
      <div
        className="absolute top-3 right-3 z-[400] flex flex-col bg-[#111C2D]/95 border border-[#273B59] rounded-md overflow-hidden shadow-lg"
        aria-label="Map zoom controls"
      >
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          className="p-2 text-slate-200 hover:bg-[#18263A] hover:text-[#22D3EE] border-b border-[#23354F] transition-colors"
          aria-label="Zoom in"
          title="Zoom in"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          className="p-2 text-slate-200 hover:bg-[#18263A] hover:text-[#22D3EE] border-b border-[#23354F] transition-colors"
          aria-label="Zoom out"
          title="Zoom out"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.setView(center, zoom, { animate: true })}
          className="p-2 text-slate-200 hover:bg-[#18263A] hover:text-[#22D3EE] transition-colors"
          aria-label="Reset map center"
          title="Reset map focus"
        >
          <LocateFixed className="w-3.5 h-3.5" />
        </button>
      </div>

      {showLegend && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 bg-[#111C2D] border border-[#23354F] rounded-md px-3 py-2 text-[11px] text-slate-300">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#36C99A] inline-block" />
              <span>Observed (OSM &amp; Historical)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#22D3EE]/35 border border-[#22D3EE] inline-block" />
              <span>Calculated Risk Sector</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#F5A623]/35 border border-dashed border-[#F5A623] inline-block" />
              <span>SIMULATED Overlay / Closure</span>
            </span>
          </div>
          <span className="text-slate-400 font-mono text-[10px]">
            {regionLabel} · Click sector to inspect
          </span>
        </div>
      )}
    </div>
  );
}
