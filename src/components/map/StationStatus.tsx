import type {StationPresence,StationStatus as Status} from '../../types/catalogStation';
import {stationStatusLabels} from '../../services/catalogSources/stationPresence';
import {useI18n} from '../../i18n';
export default function StationStatus({station,status}:{station:StationPresence;status?:Status}) {
 const {t,language}=useI18n();
 const current=status||station.status;
 return <div className="station-status-details">
  <span className={'station-status-badge station-status-'+current}>{t(stationStatusLabels[current])}</span>
  {station.lastObservedAt&&<div>{t('Last known measurement')}: <span translate="no">{new Date(station.lastObservedAt).toLocaleString(language==='de'?'de-DE':'en-GB',{timeZone:'Europe/Berlin'})}</span></div>}
  <div>{t('Location from catalog')}{station.locationAccuracy==='approximate'?' ('+t('Approximate location')+')':''}</div>
 </div>;
}
