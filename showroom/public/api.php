<?php

// The live site's door to the back office: .htaccess sends /api/… here. The code sits beside this folder, out of the web server's reach.
require dirname(__DIR__).'/app/public/index.php';
