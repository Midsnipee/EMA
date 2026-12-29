# Flux solaire

Shows the energy flows of the house in Gladys: panels → house, panels →
Urban Solar virtual battery, virtual battery → house.

## Requirements

The **flux-solaire service** runs on your network (container
`ghcr.io/midsnipee/ema:flux-solaire`, e.g. on a NAS). It reads in Gladys the
power of the APsystems ECU and the Ecojoko instant power, and keeps the
estimated balance of the virtual battery. This integration reads that
service, nothing else.

## Configuration

1. **flux-solaire service address**: `http://<NAS>:8085`.
2. **Animated page** (optional): an **https** address of the animated page,
   for a "See the animation" button. Gladys only opens https links.
3. Save, click **Test the service**, then open **Discovery** and create the
   **Flux solaire** device.
4. On the dashboard, add the **Solar flows** widget.

## The device

| Feature | Unit |
|---|---|
| Solar production | W |
| House consumption | W |
| Solar used on site | W |
| Injection to the virtual battery | W |
| Drawn from the virtual battery | W |
| Estimated virtual battery balance | kWh |
| Self-consumption | % |

Usable in scenes (e.g. injection > 1,000 W → start the washing machine). The
balance is an estimate kept by the service: correct it from the service
page.

## The Urban Solar virtual battery

A second device, **Batterie virtuelle Urban Solar**, with the energy of the
day: **sent to the battery today** (kWh injected) and **taken from the
battery today** (kWh drawn). The flux-solaire service computes them from the
Ecojoko power every 10 s and resets them at midnight. A gap of more than 10
minutes in the service is not counted.

## The widgets

**Solar flows**: panels, house and virtual battery, dots moving along the
active flows (faster with the power), and six readings on the right. At night a
moon replaces the sun. The **Theme of the picture** setting (light or dark)
matches the Gladys theme; the picture has its own background, so it stays
readable either way. The bars of the battery are a drawing, not a level: a
virtual battery has no maximum capacity.

**Daily energy**: production and consumption since midnight, balance of the
virtual battery and of the day.

## Troubleshooting

- **"The flux-solaire service does not answer"**: wrong address or the
  container is stopped. Open the address in a browser.
- **"le service n'arrive pas à lire Gladys"**: see the flux-solaire
  container logs (Gladys credentials, features not found).
