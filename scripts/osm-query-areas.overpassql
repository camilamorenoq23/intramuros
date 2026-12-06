[out:json][timeout:90];
// Áreas del Centro Histórico de Trujillo: plazas, parques, jardines, bermas y monumentos
(
  nwr["leisure"](-8.1185,-79.0350,-8.1035,-79.0195);
  nwr["landuse"~"grass|recreation_ground|village_green|flowerbed"](-8.1185,-79.0350,-8.1035,-79.0195);
  nwr["place"="square"](-8.1185,-79.0350,-8.1035,-79.0195);
  nwr["area:highway"](-8.1185,-79.0350,-8.1035,-79.0195);
  nwr["highway"="pedestrian"]["area"="yes"](-8.1185,-79.0350,-8.1035,-79.0195);
  nwr["highway"="pedestrian"](-8.1185,-79.0350,-8.1035,-79.0195);
  nwr["historic"](-8.1185,-79.0350,-8.1035,-79.0195);
  nwr["tourism"="artwork"](-8.1185,-79.0350,-8.1035,-79.0195);
  nwr["amenity"="fountain"](-8.1185,-79.0350,-8.1035,-79.0195);
  nwr["natural"~"scrub|grassland|tree_row|wood"](-8.1185,-79.0350,-8.1035,-79.0195);
  nwr["barrier"~"hedge|kerb"](-8.1185,-79.0350,-8.1035,-79.0195);
  way["traffic_calming"="island"](-8.1185,-79.0350,-8.1035,-79.0195);
  way["area"="yes"](-8.1185,-79.0350,-8.1035,-79.0195);
);
out geom;
