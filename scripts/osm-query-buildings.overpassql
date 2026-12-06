[out:json][timeout:180];
// Edificios y lugares con nombre del Centro Histórico de Trujillo (dentro del óvalo),
// más referencias grandes de afuera (estadio, coliseo, universidad).
(
  way["building"](-8.1172,-79.0336,-8.1046,-79.0210);
  relation["building"](-8.1172,-79.0336,-8.1046,-79.0210);
  nwr["amenity"](-8.1172,-79.0336,-8.1046,-79.0210);
  nwr["shop"](-8.1172,-79.0336,-8.1046,-79.0210);
  nwr["tourism"](-8.1172,-79.0336,-8.1046,-79.0210);
  nwr["office"](-8.1172,-79.0336,-8.1046,-79.0210);
  nwr["emergency"](-8.1172,-79.0336,-8.1046,-79.0210);
  nwr["name"~"Mansiche|Gran Chim|Universidad Nacional de Trujillo",i](-8.1300,-79.0480,-8.0900,-79.0100);
  nwr["amenity"="university"](-8.1300,-79.0480,-8.0900,-79.0100);
);
out geom;
