# Nagelwand

Eigenständige Clean-Room-Alternative zu Geosoft Nagel-/Ankerwand als statischer Web-Prototyp. Es wurde weder der Quellcode noch die EXE dekompiliert oder übernommen.

## Funktionsumfang

- Gerade Nagelwand mit horizontaler Geländeoberkante und homogenem Boden
- Benutzerdefinierter kreisförmiger Gleitkörper durch den Wandfuß
- Vereinfachtes Lamellenverfahren mit Momenten um den Kreismittelpunkt
- Effektive Kohäsion, Reibung und vereinfachter hydrostatischer Porenwasserdruck
- Nägel mit eingegebener Zugkraft; ihr Widerstandsmoment wird nur bei einem Schnitt mit der Gleitfläche angesetzt
- SVG-Querschnitt und JSON-Berichtsexport

## Wichtige Grenzen

**Dieser Prototyp ist nicht zertifiziert und nicht für den verbindlichen Baunachweis geeignet.**

Nicht implementiert sind insbesondere polygonale Gleitflächen, eine automatische Suche nach dem kritischsten Gleitkreis, geschichteter Boden, Erddruck- und Verkleidungsbemessung, EC-2-/EC-7-Nachweise, Nagelaußentragfähigkeit, Stahlbemessung, Setzungen und Erdbeben. Die Tests prüfen mathematische Plausibilität, nicht die Übereinstimmung mit Geosoft oder eine normgerechte Bemessung.

## Starten

Voraussetzungen: ein aktueller Browser und Python 3. Es sind keine Pakete zu installieren.

```bash
npm start
```

Danach lokal `http://127.0.0.1:8000` öffnen. Der Server bindet ausschließlich an Loopback. Alternativ kann `index.html` über einen beliebigen statischen Webserver bereitgestellt werden.

## Koordinaten und Einheiten

- Wandfuß: `(0, 0)`; x positiv in den Boden, y positiv nach oben
- Längen in m, Kräfte pro laufendem Wandmeter in kN/m, Momente in kNm/m
- Wand- und Nagelwinkel in Grad gegen die Horizontale
- Leerer Grundwasserstand bedeutet ein trockener Gleitkörper; negative Werte legen die Wasserlinie unter den Wandfuß
- Der Gleitkreisradius entspricht dem Abstand zwischen eingegebenem Mittelpunkt und Wandfuß

## Tests und Syntaxprüfung

Voraussetzung: Node.js 22 oder eine andere Version mit `node:test`.

```bash
npm test
npm run check
```

## Rechenmodell

Der Gleitkörper wird aus Wand, Geländeoberkante und Kreisbogen gebildet. Vertikale Lamellen liefern Flächen, Schwerpunkte und Gewichtskräfte. Das treibende Moment entsteht aus den Gewichtskräften um den Kreismittelpunkt. Der Bodenwiderstand verwendet die Bogenlänge je Lamelle, effektive Kohäsion und die vereinfachte Normalkraft `W · cos(α) − u · l`. Nagelzugkräfte wirken vom Nagelkopf zum Ende. Ihr vorzeichenbehaftetes Moment wird aus dem senkrechten Abstand zur Nagelwirkungslinie bestimmt: Entgegen der treibenden Rotation erhöht es den Widerstand, in gleichem Drehsinn vermindert es ihn und löst eine Warnung aus. Zwischenlamellenkräfte und komplexe Spannungszustände werden nicht berücksichtigt.
