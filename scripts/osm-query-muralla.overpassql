[out:json][timeout:90];
// Restos de la muralla de Trujillo (baluartes, lienzos, portadas), también en el borde del óvalo.
(
  nwr["name"~"Baluarte|Muralla|Portada|Herrera",i](-8.1190,-79.0355,-8.1025,-79.0190);
  nwr["historic"~"citywalls|city_wall|city_gate|fort|castle|ruins|bastion|archaeological_site"](-8.1190,-79.0355,-8.1025,-79.0190);
  nwr["barrier"="city_wall"](-8.1190,-79.0355,-8.1025,-79.0190);
  nwr["defensive_works"](-8.1190,-79.0355,-8.1025,-79.0190);
);
out center tags;
