<?php
// Vorlage für /werkbank-private/config.php auf dem Hostinger-Server (eine Ebene über public_html). Nicht ins Git mit echten Werten!
return [
  'db_name' => 'u685288958_werkbank',
  'db_user' => 'u685288958_werkbank',
  'db_pass' => 'HIER-DAS-DATENBANKPASSWORT',
  'app_secret' => 'ZUFAELLIGE-ZEICHENKETTE',
  'google_client_id' => '', // Web-Client-ID aus der Google Cloud Console, leer = Google-Knopf aus
  'mail_from' => 'no-reply@3druckwerkbank.com',
  'base_url' => 'https://3druckwerkbank.com', // Adresse für den Link in der Passwort-E-Mail
  'contact' => '', // eine Zeile für die Datenschutzseite: an wen man sich wendet (Name, E-Mail). Leer = die Seite sagt, dass kein Kontakt eingetragen ist. Nur der Node-Server liest sie; in der Umgebung heißt sie WERKBANK_CONTACT
];
