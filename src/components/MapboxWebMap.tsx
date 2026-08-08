import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { MAPBOX_PUBLIC_TOKEN, DEFAULT_MAP_CENTER } from '../config/mapbox';

// react-native-webview's prop types clash with the React 19 typings; casting to
// a permissive component avoids the false-positive overload error at call sites.
const AnyWebView = WebView as unknown as React.ComponentType<any>;

export interface MapMarker {
  id?: string;
  latitude: number;
  longitude: number;
  title?: string;
  color?: string;
  /** Extra detail rendered inside the marker popup. */
  status?: string;
  price?: string;
  address?: string;
  rooms?: string;
  /** Free-hand line shown at the bottom of the popup (e.g. occupancy deadline). */
  note?: string;
}

export type RouteProfile = 'driving' | 'walking' | 'cycling';

export interface RouteInfo {
  markerId?: string;
  title?: string;
  /** Route length in metres. */
  distance: number;
  /** Estimated travel time in seconds. */
  duration: number;
}

interface MapboxWebMapProps {
  /** 'pick' lets the user tap to drop/move a pin; 'view' just displays markers. */
  mode?: 'pick' | 'view';
  center?: { latitude: number; longitude: number };
  zoom?: number;
  markers?: MapMarker[];
  /** Called (pick mode) with the tapped coordinates. */
  onPick?: (coords: { latitude: number; longitude: number }) => void;
  /**
   * When true, tapping a marker draws a route to it from `origin` using the
   * Mapbox Directions API. Requires `origin` to be set.
   */
  routing?: boolean;
  /** The traveller's position â€” start point for routing. */
  origin?: { latitude: number; longitude: number } | null;
  routeProfile?: RouteProfile;
  onRoute?: (info: RouteInfo) => void;
  onRouteError?: (message: string) => void;
  onMarkerPress?: (marker: { id?: string; title?: string }) => void;
  /**
   * Move the camera (and, in pick mode, the pin) without reloading the map.
   *
   * Use this rather than changing `center` for anything that updates while the
   * map is on screen: `center` is baked into the HTML, so changing it rebuilds
   * the WebView.
   */
  focus?: { latitude: number; longitude: number; zoom?: number } | null;
  /**
   * Start in 3D: pitched camera, extruded buildings and terrain relief.
   * A toggle control is shown whenever `allow3D` is true.
   */
  threeD?: boolean;
  allow3D?: boolean;
  /** Show the satellite / streets basemap switcher. */
  allowSatellite?: boolean;
  /** Colour key drawn bottom-left, matching the web map. */
  legend?: { color: string; label: string }[];
  style?: any;
}

/**
 * Mapbox GL JS rendered inside a WebView. Uses the public pk token â€” no native
 * Mapbox SDK required, so it works in any build and needs no secret token.
 *
 * Routing is performed inside the WebView against the Mapbox Directions API so
 * the drawn line and the reported distance/duration always come from the same
 * response.
 */
export const MapboxWebMap: React.FC<MapboxWebMapProps> = ({
  mode = 'view',
  center,
  zoom = 14,
  markers = [],
  onPick,
  routing = false,
  origin,
  routeProfile = 'driving',
  onRoute,
  onRouteError,
  onMarkerPress,
  threeD = false,
  allow3D = false,
  allowSatellite = false,
  legend,
  focus,
  style,
}) => {
  const webRef = useRef<any>(null);

  const resolvedCenter = center ?? DEFAULT_MAP_CENTER;

  // Content-based keys so the HTML is only rebuilt when what it renders
  // actually changes, not merely because the caller passed a fresh array.
  const markersKey = JSON.stringify(markers);
  const legendKey = JSON.stringify(legend ?? null);

  // `origin` and `routeProfile` are pushed in through injectJavaScript rather
  // than baked into the HTML, so acquiring a GPS fix (or switching profile)
  // updates the map in place instead of reloading it and losing the route.
  const html = useMemo(() => {
    const markersJson = markersKey;
    const initialPin = mode === 'pick' && center ? JSON.stringify(center) : 'null';

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link href="https://api.mapbox.com/mapbox-gl-js/v3.7.0/mapbox-gl.css" rel="stylesheet" />
<script src="https://api.mapbox.com/mapbox-gl-js/v3.7.0/mapbox-gl.js"></script>
<style>
  /* height:100% on its own collapses in some Android WebViews when the parent
     has no explicit height, which is what left the canvas letterboxed inside
     its container. Pinning to the viewport makes the map fill the WebView
     whatever the host lays it out as. */
  html, body { margin:0; padding:0; height:100%; width:100%; overflow:hidden;
    background:#E8F0EE; }
  #map { position:absolute; top:0; right:0; bottom:0; left:0; }
  .mapboxgl-ctrl-bottom-right .mapboxgl-ctrl { margin:0 8px 8px 0; }
  .hint { position:absolute; top:10px; left:50%; transform:translateX(-50%);
    background:rgba(26,60,52,0.92); color:#fff; padding:6px 12px; border-radius:20px;
    font-family:sans-serif; font-size:12px; z-index:2; }
  .ctrls { position:absolute; left:10px; top:10px; z-index:3; display:flex; flex-direction:column; gap:6px; }
  .ctrl { background:rgba(255,255,255,.95); border:1px solid #E5E7EB; border-radius:8px;
    padding:7px 11px; font-family:sans-serif; font-size:12px; font-weight:700; color:#4B5563;
    cursor:pointer; box-shadow:0 1px 3px rgba(0,0,0,.15); }
  .ctrl.on { background:#1A3C34; color:#fff; border-color:#1A3C34; }
  .mk-pop { font-family:sans-serif; font-size:12px; line-height:1.5; min-width:150px; }
  .mk-pop b { display:block; font-size:13px; color:#1F2937; margin-bottom:3px; }
  .mk-pop .st { display:inline-block; font-size:10px; font-weight:700; padding:2px 7px;
    border-radius:999px; margin-bottom:4px; text-transform:capitalize; }
  .mk-pop .row { color:#4B5563; }
  .mk-pop .go { display:block; margin-top:6px; background:#2563EB; color:#fff; border:none;
    border-radius:6px; padding:6px 9px; font-weight:700; font-size:11px; cursor:pointer; width:100%; }
  .legend { position:absolute; left:10px; bottom:10px; background:rgba(255,255,255,.94);
    border:1px solid #E5E7EB; border-radius:10px; padding:7px 10px; font-family:sans-serif;
    font-size:11px; color:#4B5563; z-index:2; box-shadow:0 1px 3px rgba(0,0,0,.15); }
  .legend span { display:flex; align-items:center; gap:6px; }
  .legend i { width:9px; height:9px; border-radius:50%; display:inline-block; }
</style>
</head>
<body>
<div id="map"></div>
${mode === 'pick' ? '<div class="hint">Tap the map to set the location</div>' : ''}
<div class="ctrls">
  ${allow3D ? `<button class="ctrl${threeD ? ' on' : ''}" id="btn3d">3D</button>` : ''}
  ${allowSatellite ? '<button class="ctrl" id="btnSat">Satellite</button>' : ''}
</div>
${
  legend && legend.length
    ? `<div class="legend">${legend
        .map(
          (l) =>
            `<span><i style="background:${l.color}"></i> ${String(l.label).replace(
              /[&<>"']/g,
              (c) =>
                ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[
                  c
                ] as string)
            )}</span>`
        )
        .join('')}</div>`
    : ''
}
<script>
  mapboxgl.accessToken = '${MAPBOX_PUBLIC_TOKEN}';
  var mode = '${mode}';
  var routingEnabled = ${routing ? 'true' : 'false'};
  var markers = ${markersJson};
  var pin = ${initialPin};
  var mapLoaded = false;
  var origin = null;
  var profile = 'driving';
  var originMarker = null;
  var pendingRoute = null;
  var lastRouteGeometry = null;

  var is3D = ${threeD ? 'true' : 'false'};
  var satellite = false;
  var STREETS = 'mapbox://styles/mapbox/streets-v12';
  var SAT = 'mapbox://styles/mapbox/satellite-streets-v12';

  // Asymmetric on purpose: the 3D/satellite buttons sit top-left, the compass
  // and geolocate top-right, the scale bar and attribution bottom-right. A
  // single uniform padding tucked pins underneath them.
  var FIT_PADDING = { top: 70, right: 60, bottom: 70, left: 60 };

  var map = new mapboxgl.Map({
    container: 'map',
    style: STREETS,
    center: [${resolvedCenter.longitude}, ${resolvedCenter.latitude}],
    zoom: ${zoom},
    pitch: is3D ? 60 : 0,
    bearing: is3D ? -20 : 0,
    antialias: true,
    // streets-v12 keeps serving detail past 18; the default cap of 22 is fine
    // but the tile source stops at 16 for some layers, so overzoom fills in.
    maxZoom: 21,
    maxPitch: 85,
    // Renders at the device's real pixel density. Without this the map is
    // drawn at 1x and looks soft on every modern phone - the single biggest
    // difference to how much detail is legible.
    pixelRatio: window.devicePixelRatio || 1,
    attributionControl: false
  });

  map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), 'top-right');
  // A scale bar is the only thing on the map that lets someone judge whether a
  // pin is 20 metres or 200 metres off.
  map.addControl(new mapboxgl.ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-right');
  map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right');

  // High-accuracy GPS with the accuracy circle drawn, so the reading's own
  // uncertainty is visible rather than implied by a dot.
  map.addControl(new mapboxgl.GeolocateControl({
    positionOptions: { enableHighAccuracy: true },
    trackUserLocation: true,
    showUserHeading: true,
    showAccuracyCircle: true
  }), 'top-right');

  // A WebView is resized by the keyboard, by rotation and by the modal it sits
  // in. Mapbox only reads its container size on creation, so without this the
  // canvas keeps the old dimensions and the map is letterboxed or clipped.
  if (window.ResizeObserver) {
    new ResizeObserver(function(){ map.resize(); }).observe(document.getElementById('map'));
  }
  window.addEventListener('resize', function(){ map.resize(); });
  window.addEventListener('orientationchange', function(){ setTimeout(function(){ map.resize(); }, 250); });

  function send(msg){
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(msg));
    }
  }

  // --- 3D: terrain relief, sky and extruded buildings -----------------------
  function add3DLayers(){
    if (!map.getSource('mapbox-dem')) {
      map.addSource('mapbox-dem', {
        type:'raster-dem', url:'mapbox://mapbox.mapbox-terrain-dem-v1',
        tileSize:512, maxzoom:14
      });
    }
    map.setTerrain({ source:'mapbox-dem', exaggeration:1.4 });

    if (!map.getLayer('sky')) {
      map.addLayer({
        id:'sky', type:'sky',
        paint:{ 'sky-type':'atmosphere', 'sky-atmosphere-sun-intensity':12 }
      });
    }

    // Aerial haze on the far ground. Without it a pitched view reads as a flat
    // tilted photograph; with it the horizon recedes and relief is legible.
    map.setFog({
      range: [0.8, 8],
      color: '#DDE5E2',
      'horizon-blend': 0.06,
      'high-color': '#B8D0E8',
      'space-color': '#0F2A24',
      'star-intensity': 0
    });

    // Extruded buildings only exist on the vector streets basemap.
    if (!satellite && !map.getLayer('3d-buildings')) {
      var layers = map.getStyle().layers || [];
      var labelLayer = null;
      for (var i = 0; i < layers.length; i++) {
        if (layers[i].type === 'symbol' && layers[i].layout && layers[i].layout['text-field']) {
          labelLayer = layers[i].id; break;
        }
      }
      if (map.getSource('composite')) {
        map.addLayer({
          id:'3d-buildings', source:'composite', 'source-layer':'building',
          filter:['==','extrude','true'], type:'fill-extrusion', minzoom:14,
          paint:{
            'fill-extrusion-color':'#D6DEDB',
            'fill-extrusion-height':['interpolate',['linear'],['zoom'],14,0,15.5,['get','height']],
            'fill-extrusion-base':['interpolate',['linear'],['zoom'],14,0,15.5,['get','min_height']],
            'fill-extrusion-opacity':0.85
          }
        }, labelLayer);
      }
    }
  }

  function remove3DLayers(){
    map.setTerrain(null);
    if (map.getLayer('3d-buildings')) map.removeLayer('3d-buildings');
    if (map.getLayer('sky')) map.removeLayer('sky');
  }

  function apply3D(){
    if (is3D) {
      add3DLayers();
      map.easeTo({ pitch:60, bearing:-20, duration:800 });
    } else {
      remove3DLayers();
      map.easeTo({ pitch:0, bearing:0, duration:800 });
    }
    var b = document.getElementById('btn3d');
    if (b) { if (is3D) b.classList.add('on'); else b.classList.remove('on'); }
  }

  function drawOrigin(){
    if (!origin) return;
    if (originMarker) { originMarker.setLngLat([origin.longitude, origin.latitude]); return; }
    originMarker = new mapboxgl.Marker({ color: '#2563EB' })
      .setLngLat([origin.longitude, origin.latitude])
      .setPopup(new mapboxgl.Popup().setText('You are here'))
      .addTo(map);
  }

  function clearRoute(){
    if (map.getLayer('route-line')) map.removeLayer('route-line');
    if (map.getSource('route')) map.removeSource('route');
  }

  window.__clearRouteState = function(){ lastRouteGeometry = null; clearRoute(); };

  function drawRoute(geometry){
    lastRouteGeometry = geometry;
    clearRoute();
    map.addSource('route', { type:'geojson', data:{ type:'Feature', properties:{}, geometry: geometry } });
    map.addLayer({
      id:'route-line', type:'line', source:'route',
      layout:{ 'line-join':'round', 'line-cap':'round' },
      paint:{ 'line-color':'#2563EB', 'line-width':5, 'line-opacity':0.85 }
    });
    var b = new mapboxgl.LngLatBounds();
    geometry.coordinates.forEach(function(c){ b.extend(c); });
    map.fitBounds(b, { padding: FIT_PADDING, maxZoom: 16 });
  }

  function routeTo(dest){
    if (!routingEnabled) return;
    if (!origin) { send({ type:'routeError', message:'Your location is not available yet.' }); return; }
    var url = 'https://api.mapbox.com/directions/v5/mapbox/' + profile + '/' +
      origin.longitude + ',' + origin.latitude + ';' + dest.longitude + ',' + dest.latitude +
      '?alternatives=false&geometries=geojson&overview=full&access_token=' + mapboxgl.accessToken;

    fetch(url).then(function(r){ return r.json(); }).then(function(json){
      if (!json.routes || !json.routes.length) {
        send({ type:'routeError', message:'No route found to this boarding house.' });
        return;
      }
      var route = json.routes[0];
      drawRoute(route.geometry);
      send({
        type:'route', markerId: dest.id, title: dest.title,
        distance: route.distance, duration: route.duration
      });
    }).catch(function(){
      send({ type:'routeError', message:'Could not load directions. Check your connection.' });
    });
  }

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c];
    });
  }

  function popupHtml(m){
    var statusColors = { available:'#DCFCE7|#166534', booked:'#FEF3C7|#B45309', occupied:'#FEE2E2|#B91C1C' };
    var sc = (statusColors[m.status] || '#E5E7EB|#4B5563').split('|');
    var h = '<div class="mk-pop">';
    h += '<b>' + esc(m.title || 'Boarding house') + '</b>';
    if (m.status) h += '<span class="st" style="background:' + sc[0] + ';color:' + sc[1] + '">' + esc(m.status) + '</span>';
    if (m.price) h += '<div class="row">' + esc(m.price) + '</div>';
    if (m.rooms) h += '<div class="row">' + esc(m.rooms) + '</div>';
    if (m.address) h += '<div class="row">' + esc(m.address) + '</div>';
    if (m.note) h += '<div class="row" style="color:#B45309">' + esc(m.note) + '</div>';
    h += '<div class="row" style="font-size:11px;color:#9CA3AF">' +
         m.latitude.toFixed(5) + ', ' + m.longitude.toFixed(5) + '</div>';
    if (routingEnabled) h += '<button class="go" data-go="' + esc(m.id || '') + '">Directions</button>';
    h += '</div>';
    return h;
  }

  function buildMarkers(){
    markers.forEach(function(m){
      var popup = new mapboxgl.Popup({ offset: 18, closeOnClick: false })
        .setHTML(popupHtml(m));
      popup.on('open', function(){
        var btn = document.querySelector('.mapboxgl-popup .go');
        if (btn) btn.addEventListener('click', function(){ routeTo(m); });
      });

      var el = new mapboxgl.Marker({ color: m.color || '#1A3C34' })
        .setLngLat([m.longitude, m.latitude])
        .setPopup(popup)
        .addTo(map);

      el.getElement().style.cursor = 'pointer';
      el.getElement().addEventListener('click', function(){
        send({ type:'markerPress', id: m.id, title: m.title });
      });

      // A single pin is the subject of the screen, so open its details
      // straight away rather than making the user hunt for a tap target.
      // With several pins that would just stack overlapping cards.
      if (markers.length === 1) {
        el.togglePopup();
      }
    });
  }

  map.on('load', function(){
    mapLoaded = true;
    send({ type: 'ready' });
    drawOrigin();
    buildMarkers();
    if (is3D) apply3D();

    if (markers.length === 1) {
      map.setCenter([markers[0].longitude, markers[0].latitude]);
    } else if (markers.length > 1) {
      var b = new mapboxgl.LngLatBounds();
      markers.forEach(function(m){ b.extend([m.longitude, m.latitude]); });
      map.fitBounds(b, { padding: FIT_PADDING, maxZoom: 16 });
    }

    if (pendingRoute) { var p = pendingRoute; pendingRoute = null; routeTo(p); }
  });

  // Switching basemap wipes custom sources/layers â€” rebuild them afterwards.
  map.on('style.load', function(){
    if (!mapLoaded) return;
    if (is3D) add3DLayers();
    if (lastRouteGeometry) drawRoute(lastRouteGeometry);
  });

  var btn3d = document.getElementById('btn3d');
  if (btn3d) btn3d.addEventListener('click', function(){
    if (!mapLoaded) return;
    is3D = !is3D; apply3D();
  });

  var btnSat = document.getElementById('btnSat');
  if (btnSat) btnSat.addEventListener('click', function(){
    if (!mapLoaded) return;
    satellite = !satellite;
    btnSat.textContent = satellite ? 'Streets' : 'Satellite';
    if (satellite) btnSat.classList.add('on'); else btnSat.classList.remove('on');
    map.setStyle(satellite ? SAT : STREETS);
  });

  // Called from React Native via injectJavaScript.
  window.__setOrigin = function(lat, lng){
    origin = { latitude: lat, longitude: lng };
    if (mapLoaded) drawOrigin();
  };
  window.__setProfile = function(p){ profile = p; };
  window.__clearRoute = function(){ if (mapLoaded) clearRoute(); };

  /**
   * Move the camera and the pin without rebuilding the page.
   *
   * Baking the centre into the HTML means changing it reloads the whole
   * WebView - which in pick mode would happen on every single tap, throwing
   * away the 3D/satellite state and flashing a blank map between taps.
   */
  window.__focus = function(lat, lng, z){
    if (!mapLoaded) return;
    map.flyTo({ center:[lng, lat], zoom: z || Math.max(map.getZoom(), 16), duration: 700 });
    if (mode === 'pick') setPin(lng, lat);
  };
  window.__routeToId = function(id){
    var m = markers.filter(function(x){ return x.id === id; })[0];
    if (!m) return;
    if (mapLoaded) routeTo(m); else pendingRoute = m;
  };

  var picker = null;

  /** Create or move the draggable pin. Silent - callers decide what to report. */
  function setPin(lng, lat){
    if (picker) { picker.setLngLat([lng, lat]); return; }
    picker = new mapboxgl.Marker({ color: '#EF4444', draggable: true })
      .setLngLat([lng, lat]).addTo(map);
    picker.on('dragend', function(){
      var ll = picker.getLngLat();
      send({ type: 'pick', latitude: ll.lat, longitude: ll.lng });
    });
  }

  if (mode === 'pick') {
    if (pin) setPin(pin.longitude, pin.latitude);

    map.on('click', function(e){
      setPin(e.lngLat.lng, e.lngLat.lat);
      send({ type: 'pick', latitude: e.lngLat.lat, longitude: e.lngLat.lng });
    });
  }

  // Allow RN to recenter the map (e.g. after capturing GPS).
  document.addEventListener('message', handleRN);
  window.addEventListener('message', handleRN);
  function handleRN(ev){
    try {
      var d = JSON.parse(ev.data);
      if (d && d.type === 'recenter') {
        map.flyTo({ center: [d.longitude, d.latitude], zoom: 15 });
        if (mode === 'pick') {
          if (picker) { picker.setLngLat([d.longitude, d.latitude]); }
          else {
            picker = new mapboxgl.Marker({ color: '#EF4444', draggable: true })
              .setLngLat([d.longitude, d.latitude]).addTo(map);
          }
        }
      }
    } catch(e){}
  }
</script>
</body>
</html>`;
  }, [
    mode,
    resolvedCenter.latitude,
    resolvedCenter.longitude,
    zoom,
    // Serialised, NOT the raw array/object references. `markers` is rebuilt by
    // .map() on every load and `legend` is usually an inline literal, so
    // depending on the references rebuilt this HTML on every render â€” which
    // reloads the whole WebView. That destroyed any drawn route the instant
    // onRoute fired and the parent re-rendered, and reset the 3D/satellite
    // toggles. Comparing the serialised content keeps the map alive.
    markersKey,
    legendKey,
    routing,
    threeD,
    allow3D,
    allowSatellite,
  ]);

  // Push the traveller's position in without reloading the map.
  useEffect(() => {
    if (!webRef.current || !origin) return;
    webRef.current.injectJavaScript(
      `window.__setOrigin && window.__setOrigin(${origin.latitude}, ${origin.longitude}); true;`
    );
  }, [origin?.latitude, origin?.longitude]);

  useEffect(() => {
    if (!webRef.current) return;
    webRef.current.injectJavaScript(
      `window.__setProfile && window.__setProfile('${routeProfile}'); true;`
    );
  }, [routeProfile]);

  // Camera moves go through injectJavaScript for the same reason origin does:
  // rebuilding the HTML would reload the WebView and lose the map's state.
  useEffect(() => {
    if (!webRef.current || !focus) return;
    webRef.current.injectJavaScript(
      `window.__focus && window.__focus(${focus.latitude}, ${focus.longitude}, ${focus.zoom ?? 0}); true;`
    );
  }, [focus?.latitude, focus?.longitude, focus?.zoom]);

  return (
    <View style={[styles.container, style]}>
      <AnyWebView
        ref={webRef}
        originWhitelist={['*']}
        source={{ html }}
        style={styles.web}
        javaScriptEnabled
        domStorageEnabled
        onMessage={(event: any) => {
          try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'pick' && onPick) {
              onPick({ latitude: data.latitude, longitude: data.longitude });
            } else if (data.type === 'markerPress' && onMarkerPress) {
              onMarkerPress({ id: data.id, title: data.title });
            } else if (data.type === 'route' && onRoute) {
              onRoute({
                markerId: data.markerId,
                title: data.title,
                distance: data.distance,
                duration: data.duration,
              });
            } else if (data.type === 'routeError' && onRouteError) {
              onRouteError(data.message || 'Could not load directions.');
            }
          } catch {
            // ignore
          }
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden' },
  web: { flex: 1, backgroundColor: 'transparent' },
});
