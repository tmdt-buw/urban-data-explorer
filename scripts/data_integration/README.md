# Data Integration Converters

These are offline conversion/maintenance utilities for the earlier typed sensor models. They are not the live Urban Data Explorer integration pipeline and do not publish to a Pod or catalog. The current map resolves curated catalog resources and executes the Python programs in `transformer/programs/`; see the [application README](../../README.md). Run the examples below from the repository root with your own input files and a separate output path. The listed sample paths are placeholders, not bundled measurements.

## Soil sensor source -> `SoilSensorModel`

```powershell
python scripts/data_integration/soil_source_to_target.py `
  input/soil-source.json `
  public/integrated/soil-target.json `
  --sensor-id soil-001 `
  --name "Tree soil sensor"
```

The source is the current IOPlant-style JSON with `location.coordinates`,
`timeStamp`, and `temperatureAtDepth_1..8` / `soilMoisture_Percent_1..8`
fields.

## Weather station source -> `WeatherStationModel`

```powershell
python scripts/data_integration/weather_catalog_source_to_target.py `
  public/weatherstation_garden.json `
  public/integrated/weather-target.json `
  --station-id catalog-station-1 `
  --name "Garden weather station" `
  --lat 51.275 `
  --lon 7.221
```

The source is the semantic-data-catalog JSON with `entries[].measurements`.
