<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <x-lpb::head :page="$lpb" />
    <link rel="stylesheet" href="/demo/build/styles.css">
    <script type="module" src="/demo/build/angular.js"></script>
</head>
<body data-framework="angular" style="max-width:1100px;margin:0 auto;padding:16px;font-family:system-ui,sans-serif">
    <div id="lpb-app"></div>
    @lpbPayload
</body>
</html>
