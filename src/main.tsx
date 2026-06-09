import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import "./leaflet-setup";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);


/**
 * 
 * const POD_WEATHER_URLS = [
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_0628ce98-ad6e-4380-a771-5f5a1900af8a.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_0febd747-f3e5-4211-909e-0fcb114468f5.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_17757d3f-0ad5-4146-bbbf-5352587ee403.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_1ee34332-5e84-4c29-9fe7-0a91d1307b10.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_36ca0cd6-d04f-4b1a-a8cf-484a335b108e.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_60d3c1f6-6a18-439c-900b-a34aac5d56ea.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_61c5c898-769a-4224-90bd-c40fbe7bcc10.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_6bbb7350-11bf-404a-b220-bc6f3ce2f7d5.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_6d824639-7500-4497-9b53-9177539d63fd.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_7faf036c-3809-4d24-b170-9aae602a2892.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_96f843f5-f650-46cd-afb9-fcce9088f179.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_9d340037-207c-4273-8484-f86030a50fa1.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_9e29c8ce-72b0-429d-bc7b-6045e7dc06c3.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_a4e0b41f-50a2-4542-9ef7-784a6351553b.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_b18930b1-4124-4c33-96ce-5de01aa28655.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_b95d43ba-1b33-49ee-8b5a-db680f20c2fa.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_b9f85181-3f91-4ad9-93ec-063b1ba94137.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_cb08995f-3bc1-4279-b2c9-9344c1aae504.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_da29251a-36f6-4b9a-8525-bdf938ab4ba3.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_f7870253-b6c4-4526-8141-891fb65f9fcb.json",
  "https://solid-community-server.tmdt.info/gesundestal/public/sensor_fb9d111a-6657-4ec8-8b50-335bf402fdce.json",
];
 */