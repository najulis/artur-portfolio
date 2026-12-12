<?php
require dirname(__DIR__).'/bootstrap.php';
header('Cache-Control: private, no-store');
http_response_code(currentAdmin() ? 204 : 403);
