# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Hydra serves the full range of people who water a property, all as primary users:

- **Everyday homeowners** who want their garden watered correctly and need to see what is happening, change a schedule, or stop the water. They may not know what GPIO, MQTT, ET₀ or Matter mean.
- **DIY and smart-home owners** who build and install the controller themselves, and connect sensors and smart-home platforms.
- **Professional landscapers and installers** who configure zones, tune soil and plant profiles, set flow limits, and diagnose faults.

Their shared job is to give each zone the water it needs, and to know quickly when something is wrong.

## Product Purpose

Hydra controls a multi-zone irrigation system from a Raspberry Pi. It schedules watering, adjusts it to conditions, monitors flow, and records what ran. The web app is the controller's local interface for setup, daily control, and diagnosis.

It succeeds when plants get the right amount of water with little attention, and when water problems are caught and explained.

## Positioning

Three things together set Hydra apart; none is secondary:

1. **Waters by plant need.** Smart run times come from each zone's soil and plant profile plus daily evapotranspiration (ET₀), with heat-wave boosts. Rain and soil-moisture checks can skip a run.
2. **Local and self-owned.** It runs on the owner's hardware with a local database. The cloud service is optional and only backs up settings.
3. **Catches water problems.** Flow monitoring detects possible leaks, excessive flow, and zones running without flow, then acts and raises an alert.

## Operating Context

- The Pi serves the web app over the local network. A separate mobile app handles Bluetooth provisioning and discovery.
- **First run:** choose the zone count and sensors, preview the GPIO pin budget, then configure.
- **Daily use:** check zone status, start or stop a zone, stop everything, review alerts, clear a rain delay.
- **Occasional use:** edit schedules, review history and water use, adjust zone profiles and units.
- **Installer and diagnostic use:** GPIO assignments, flow safety thresholds, soil sensors, Matter pairing, reset and shutdown. The Advanced page is behind a PIN.

## Capabilities and Constraints

**Capabilities**

- 1–10 zones in setup, or 1–5 when per-zone flow sensors are enabled. Hydra is not limited to seven zones, despite the "7Z" name in the design brief.
- Schedules at fixed times or relative to sunrise and sunset, with rain skip, priority, smart duration and expiry.
- Weather, forecast, rain delay, hardiness zone and heat-wave protection.
- Zigbee soil sensors over MQTT, and an optional Matter bridge.
- Flow safety: excessive flow stops all zones and closes the master valve; a possible leak closes the master valve; no flow stops the affected zone.

**Fixed constraints**

- **The core works offline.** Zones and schedules must be usable on the local network without internet, including fonts and icons. Weather, location search and cloud sync may need a connection, but losing it must not block core control.
- **Phone and desktop are equal.** Every task must be fully possible at both sizes.

**Terminology:** zone, schedule, master valve, rain delay, rain skip, flow (GPM), zone profile, hardiness zone, alert.

**Known gaps against these constraints**

- Fonts and Material Symbols icons currently load from Google, so they are not guaranteed offline.
- The mobile bottom navigation omits History and Advanced.

**Open decisions**

- The design brief says a closed master valve locks out zone requests. The server instead opens the master valve when a zone starts. The intended behavior is undecided.
- The brief calls for "Slide to Start" to prevent accidental watering. Whether this is still required is undecided.

## Brand Commitments

- The name is **Hydra** (written HYDRA in the interface).
- The HYDRA-7Z design specification is binding: `../../hydra7z-design/hydra_7z_design_documentation_design.md`. Supporting screens and a second design document are in `../../hydra7z-design/stitch/`.
- Where the brief conflicts with offline use, phone and desktop parity, or accessibility, raise the conflict rather than silently dropping either requirement.

## Evidence on Hand

- Zone, schedule, log, alert, flow and weather data come from the controller API. In development the hardware is mocked, so its flow readings are not field evidence.
- **Pressure is not measured.** The server returns a random placeholder for `pressurePsi`. Do not present it as a real reading, even though the design brief shows pressure.
- Garden background images are in `public/bg/`.
- No testimonials, customer counts, water-savings figures or certifications are on hand. Do not invent them.

## Product Principles

1. **Plain first, depth within reach.** A homeowner can act without technical vocabulary, and an installer can still reach every detail.
2. **Explain every automatic decision.** When Hydra skips, extends or stops watering, say what happened and why.
3. **Safety is always close.** Stopping water and understanding a critical alert take priority over everything else.
4. **Local control never depends on the cloud.**
5. **Show only what is known.** Distinguish measured, estimated, missing and stale values.

## Accessibility & Inclusion

WCAG 2.2 AA is required across the web app, on both phone and desktop.
