<?php
require __DIR__.'/bootstrap.php';
requireAdmin();
header('Location: /admin/studio/?homepage=1',true,302);
exit;
