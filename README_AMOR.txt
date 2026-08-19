PRUEBAS

avatarAPI.spawn("Omar"); avatarAPI.spawn("Juan");

Amor mutuo:
avatarAPI.love("Omar", "Juan");
avatarAPI.love("Juan", "Omar");

Amor unilateral:
avatarAPI.love("Omar", "Juan");

Odio:
avatarAPI.hate("Omar", "Juan");

Quitar relación:
avatarAPI.clearRelationship("Omar", "Juan");

Consultar:
avatarAPI.relationship("Omar", "Juan");

Amor mutuo mantiene una distancia aproximada y muestra corazones flotantes.
El anti-amontonamiento se aplica también cuando están quietos.
