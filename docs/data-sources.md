# Data sources and terms

Every outside source Cumulus reads, and what to confirm before a public launch. What the data cannot show is listed on
the help page (`/help/#data`) and in the MCP's blind-spots resource.

| Data | Source | Note |
| --- | --- | --- |
| Felling notices, stands | Metsaregister WFS (`metsaregister:teatis`, `teatis_arhiiv`) | Only approved notices are public; suspended or annulled ones are not. The raw `raadatud_metsateatised` layer needs a login |
| Habitats, bird records | EELIS WFS (bird areas, peatlands, woodland key habitats, Natura habitat areas, nature reserves and parks, conservation areas, offset forests) | Exact sites of the most protected species are hidden |
| Clearcuts 2011–2016, mining, peat | Estonian Environment Agency GeoServer | Registered, not proof of activity |
| Base imagery | Esri World Imagery and Reference labels; Land Board orthophoto tiles | **Confirm the terms in writing before a public launch**: Esri's terms for keyless direct tile use on a public site are unclear, and the Land Board plans to lower the resolution and require a login for its public tier |

Base imagery is only a backdrop: swapping it does not change any score.
