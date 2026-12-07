[out:json][timeout:90];
// Lugares candidatos del Centro Histórico de Trujillo: históricos, museos e iglesias.
// (Lo usa scripts/osm-candidates.ts; el resultado se guarda en referencia/osm/candidatos.json.)
(
  nwr["historic"](-8.1172,-79.0336,-8.1046,-79.0210);
  nwr["tourism"="museum"](-8.1172,-79.0336,-8.1046,-79.0210);
  nwr["amenity"="place_of_worship"](-8.1172,-79.0336,-8.1046,-79.0210);
  nwr["building"~"^(church|cathedral|chapel|monastery|convent)$"](-8.1172,-79.0336,-8.1046,-79.0210);
);
out center tags;
