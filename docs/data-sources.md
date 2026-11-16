# Data sources and terms

Every outside source Cumulus reads, and what to confirm before a public launch. What the data cannot show is listed on
the help page (`/help/#data`) and in the MCP's blind-spots resource.

| Data | Source | Note |
| --- | --- | --- |
| Felling notices, stands | Metsaregister WFS (`metsaregister:teatis`, `teatis_arhiiv`) | Only approved notices are public; suspended or annulled ones are not. The raw `raadatud_metsateatised` layer needs a login |
| Habitats, bird records | EELIS WFS (bird areas, peatlands, key habitats, Natura habitats, protected areas, limited-management) | Exact sites of the most protected species are hidden |
| Clearcuts 2011–2016, mining, peat | Estonian Environment Agency GeoServer | Registered, not proof of activity |
| Height map (nDSM), 2020–23 | Land Board WMS (EPSG:3301) | Used for training labels and the forest-at-survey mask |
| Satellite imagery | Sentinel-2 L2A from AWS Earth Search | Open, no login |
| Base imagery | Esri World Imagery and Reference labels; Land Board orthophoto tiles | **Confirm the terms in writing before a public launch**: Esri's terms for keyless direct tile use on a public site are unclear, and the Land Board plans to lower the resolution and require a login for its public tier |

The satellite and base-map layers are separate: swapping the base imagery does not change any score.
