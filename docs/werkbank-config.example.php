<?php
// Vorlage für werkbank-private/config.php auf dem Hostinger-Server (neben public_html der Hauptdomain). Nicht ins Git mit echten Werten!
// Die Form ist ein PHP-Array, weil die Datei vom alten PHP-Weg stammt. Heute liest sie der Node-Server (server/index.js, loadConfig):
// Er führt nichts aus, er liest nur die Paare 'schlüssel' => 'wert'. Umgebungsvariablen der Website haben Vorrang. Siehe docs/Login-Einrichtung.md.
return [
  'db_name' => 'NAME-DER-DATENBANK', // steht im hPanel unter „Datenbanken“ (Kontoname, Unterstrich, Name); nie ins Git
  'db_user' => 'NAME-DES-DATENBANKNUTZERS',
  'db_pass' => 'HIER-DAS-DATENBANKPASSWORT',
  'app_secret' => 'ZUFAELLIGE-ZEICHENKETTE',
  'google_client_id' => '', // Web-Client-ID aus der Google Cloud Console, leer = Google-Knopf aus
  'mail_from' => 'no-reply@3druckwerkbank.com',
  'base_url' => 'https://3druckwerkbank.com', // Adresse für die Links in den E-Mails (Bestätigung, neues Passwort, Einladung)
  // Postfach der Domain für diese E-Mails; ohne die drei Werte verschickt der Server nichts und registriert ohne Bestätigung
  'smtp_host' => 'smtp.hostinger.com',
  'smtp_port' => '465',
  'smtp_user' => '',
  'smtp_pass' => '',
  'privat' => false, // true: die Seite ist privat, auch wenn privat.json einmal fehlt (dann kommt niemand hinein, statt alle). In der Umgebung heißt sie WERKBANK_NUR_PRIVAT
  'contact' => '', // eine Zeile für die Datenschutzseite: an wen man sich wendet (Name, E-Mail). Leer = die Seite sagt, dass kein Kontakt eingetragen ist. In der Umgebung heißt sie WERKBANK_CONTACT
];
