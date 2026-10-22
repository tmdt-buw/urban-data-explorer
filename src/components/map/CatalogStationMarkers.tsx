import {Marker,Popup,Tooltip} from 'react-leaflet';
import type {StationPresence} from '../../types/catalogStation';
import {catalogPresenceIcon} from './mapUtils';
import StationStatus from './StationStatus';
import {useI18n} from '../../i18n';
export default function CatalogStationMarkers({stations}:{stations:StationPresence[]}) {
 const {t}=useI18n();
 return <>{stations.map(station=><Marker key={station.kind+'|'+station.id}
  title={station.name} position={[station.lat,station.lon]} icon={catalogPresenceIcon(station.kind,station.status)}>
  <Tooltip direction="top" offset={[0,-8]} sticky><strong translate="no">{station.name}</strong><StationStatus station={station}/></Tooltip>
  <Popup autoPanPaddingTopLeft={[10, 80]}><div className="catalog-station-popup"><strong translate="no">{station.name}</strong><StationStatus station={station}/>
   <p>{t('Coordinates:')} <span translate="no">{station.lat}, {station.lon}</span></p>
   <p>{t('Pod')}: <span translate="no">{station.podName}</span></p>
   <a href={station.catalogUrl} target="_blank" rel="noreferrer">{t('Catalog entry')}</a>
  </div></Popup>
 </Marker>)}</>;
}
