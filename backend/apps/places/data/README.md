# Egypt blood donation centres — dataset for Agentic Based Blood Bank

- 28 National Blood Transfusion Services centres (Ministry of Health and Population) — all 27 governorates covered — plus 5 Egyptian Red Crescent blood banks.
- Sources: https://www.elwatannews.com/news/details/4965405 (NBTS list of 28 centres with addresses and phones), https://egyptianrc.org/ERC-Activities/Activities/ActivityDetails/11 (Red Crescent blood banks and phones).
- `is_demo=false`: real public centres. 26/33 are `coords_precision=geocoded` (OpenStreetMap Nominatim, 2026-12-12): on the centre's building, or on the landmark/street named in its address — `geocode_query` says which. The other 7 (Damanhur, Aswan, Beni Suef, Suez, Port Said, Red Crescent Tanta and Damanhur) are not in OpenStreetMap and stay at city level (`approximate_city`); the site shows them without a pin-exact maps link.
- Mobile vans, schedules, stock levels and donor numbers are NOT real: generate them as synthetic demo data with `is_demo=true` and show the label "بيانات تجريبية للعرض فقط / Demo data for testing only" wherever they appear.
- Phone numbers are the centres' public institutional numbers from the sources above; verify before any real-world use.
