param([Parameter(Mandatory)][string]$Catalog)
$ErrorActionPreference='Stop'
$cat=Get-Content -LiteralPath $Catalog -Raw|ConvertFrom-Json
if($cat.installerIntegration -notin @(18,19,20,21,22,23,24,25,26,27,28)){throw 'Missing installer compatibility guard for complete app-owned runtimes'}
if($cat.installerIntegration -ge 22){
 $external=@((Get-Content -LiteralPath (Join-Path $PSScriptRoot '../internal/catalog/managed-apps.json') -Raw|ConvertFrom-Json).apps|Where-Object independentDistribution)
 foreach($app in $external){
  if(($cat.apps|Where-Object id -CEQ $app.id) -or ($cat.packages.PSObject.Properties.Name|Where-Object {$_ -ceq $app.id -or $_ -like ($app.id+'-*')})){throw ('Bundled independent app: '+$app.id)}
 }
}else{
 $froststock=$cat.apps|Where-Object id -CEQ 'froststock'
 if($froststock.version -ne '0.1.0-preview.1' -and $cat.installerIntegration -lt 19){throw 'Froststock requires a loopback-capable Workspace installer'}
 if(-not $froststock.oidc -or -not $froststock.stripPrefix -or $froststock.route -cne '/froststock' -or $froststock.callback -cne '/froststock/auth/callback' -or $froststock.port -ne 9048 -or 'drive' -cnotin $froststock.depends -or $cat.packages.froststock.file -cne 'Froststock.exe' -or -not $cat.packages.'froststock-contract'){throw 'Froststock managed contract is incomplete'}
}
$podcasts=$cat.apps|Where-Object id -CEQ 'podcasts'
if(-not $podcasts.oidc -or $podcasts.route -cne '/podcasts' -or $podcasts.callback -cne '/podcasts/auth/callback' -or $podcasts.port -ne 9044 -or $cat.packages.podcasts.file -cne 'MyPodcasts.exe' -or -not $cat.packages.'podcasts-contract' -or -not $cat.packages.'podcasts-manifest'){throw 'Podcasts managed contract incomplete'}
$pet=$cat.apps|Where-Object id -CEQ 'pet'
if(-not $pet.oidc -or -not $pet.stripPrefix -or $pet.route -cne '/pet' -or $pet.callback -cne '/pet/auth/callback' -or $pet.port -ne 9046 -or $cat.packages.pet.file -cne 'Pet.exe' -or -not $cat.packages.'pet-contract' -or -not $cat.packages.'pet-notices'){throw 'Pet managed runtime contract is incomplete'}
$sunnyMoon=$cat.apps|Where-Object id -CEQ 'sunnymoon'
if(-not $sunnyMoon.oidc -or $sunnyMoon.route -cne '/sunnymoon' -or $sunnyMoon.callback -cne '/sunnymoon/auth/callback' -or $sunnyMoon.port -ne 9047 -or $cat.packages.sunnymoon.file -cne 'SunnyMoon.exe' -or -not $cat.packages.'sunnymoon-contract' -or -not $cat.packages.'sunnymoon-font-ofl' -or -not $cat.packages.'sunnymoon-font-source'){throw 'Sunny & Moon managed contract is incomplete'}
if($cat.installerIntegration -ge 23){
 $myMusic=$cat.apps|Where-Object id -CEQ 'mymusic'
 if(-not $myMusic.oidc -or -not $myMusic.stripPrefix -or $myMusic.route -cne '/mymusic' -or $myMusic.callback -cne '/mymusic/auth/callback' -or $myMusic.port -ne 9049 -or 'accounts' -cnotin $myMusic.depends -or $cat.packages.mymusic.file -cne 'MyMusic.exe' -or -not $cat.packages.'mymusic-contract' -or -not $cat.packages.'mymusic-notices'){throw 'Vuno managed contract is incomplete'}
}
if($cat.installerIntegration -ge 24){
 $fieldnotes=$cat.apps|Where-Object id -CEQ 'fieldnotes'
 if(-not $fieldnotes.oidc -or -not $fieldnotes.stripPrefix -or $fieldnotes.route -cne '/fieldnotes' -or $fieldnotes.callback -cne '/fieldnotes/auth/callback' -or $fieldnotes.port -ne 9050 -or 'accounts' -cnotin $fieldnotes.depends -or $cat.packages.fieldnotes.file -cne 'AIFieldnotes.exe' -or -not $cat.packages.'fieldnotes-contract' -or -not $cat.packages.'fieldnotes-ui-notices'){throw 'AI Fieldnotes managed contract is incomplete'}
}
if($cat.installerIntegration -ge 25){
 $wardrobe=$cat.apps|Where-Object id -CEQ 'wardrobe'
 if(-not $wardrobe.oidc -or -not $wardrobe.stripPrefix -or $wardrobe.route -cne '/wardrobe' -or $wardrobe.callback -cne '/wardrobe/auth/callback' -or $wardrobe.port -ne 9051 -or 'accounts' -cnotin $wardrobe.depends -or 'drive' -cnotin $wardrobe.depends -or $cat.packages.wardrobe.file -cne 'MyWardrobe.exe' -or -not $cat.packages.'wardrobe-contract' -or -not $cat.packages.'wardrobe-notices'){throw 'My Wardrobe managed contract is incomplete'}
}
if($cat.installerIntegration -ge 26){
 $beacon=$cat.apps|Where-Object id -CEQ 'beacon'
 if(-not $beacon.oidc -or -not $beacon.stripPrefix -or $beacon.route -cne '/beacon' -or $beacon.callback -cne '/beacon/auth/callback' -or $beacon.port -ne 9052 -or 'accounts' -cnotin $beacon.depends -or $cat.packages.beacon.file -cne 'BeaconDot.exe'){throw 'Beacon Dot managed launch contract is incomplete'}
 foreach($owned in @('beacon-node','beacon-node-license','beacon-server-server.mjs','beacon-web-index.html','beacon-contract')){if(-not $cat.packages.$owned){throw "Beacon Dot is missing $owned"}}
}
if($cat.installerIntegration -ge 27){
 $pipkin=$cat.apps|Where-Object id -CEQ 'pipkin'
 if(-not $pipkin.oidc -or -not $pipkin.stripPrefix -or $pipkin.route -cne '/pipkin' -or $pipkin.callback -cne '/pipkin/auth/callback' -or $pipkin.port -ne 9053 -or 'accounts' -cnotin $pipkin.depends -or $cat.packages.pipkin.file -cne 'PipkinVoiceStudio.exe' -or $cat.packages.'pipkin-runtime'.file -cne 'PipkinVoiceStudio/runtime.zip' -or -not $cat.packages.'pipkin-contract' -or -not $cat.packages.'pipkin-guide'){throw 'Pipkin Voice Studio managed runtime contract is incomplete'}
}
if($cat.installerIntegration -ge 28){
 $myAgent=$cat.apps|Where-Object id -CEQ 'myagent'
 if(-not $myAgent.oidc -or -not $myAgent.stripPrefix -or $myAgent.route -cne '/myagent' -or $myAgent.callback -cne '/myagent/auth/callback' -or $myAgent.port -ne 9054 -or 'accounts' -cnotin $myAgent.depends -or $myAgent.health -cne '/healthz' -or $cat.packages.myagent.file -cne 'MyAgent.exe'){throw 'My Agent managed launch contract is incomplete'}
 foreach($owned in @('myagent-contract','myagent-guide','myagent-notices','myagent-license')){if(-not $cat.packages.$owned){throw "My Agent is missing $owned"}}
}
$gameStudio=$cat.apps|Where-Object id -CEQ 'gamestudio'
if(-not $gameStudio.oidc -or $gameStudio.route -cne '/gamestudio' -or $gameStudio.port -ne 9045 -or $cat.packages.gamestudio.file -cne 'GameStudio.exe' -or -not $cat.packages.'gamestudio-contract'){throw 'Game Studio runtime contract is incomplete'}
$websearch=$cat.apps|Where-Object id -CEQ 'websearch'
if(-not $websearch.oidc -or $websearch.route -cne '/websearch' -or $websearch.port -ne 9043 -or $cat.packages.websearch.file -cne 'WebSearch.exe' -or -not $cat.packages.'websearch-contract' -or @($cat.packages.PSObject.Properties.Name|Where-Object {$_ -like 'websearch-runtime-*'}).Count -lt 20){throw 'Web Search portable runtime contract is incomplete'}
$survival=$cat.apps|Where-Object id -CEQ 'survival'
if(-not $survival.oidc -or $survival.route -cne '/survival' -or $survival.callback -cne '/survival/auth/callback' -or $survival.port -ne 9041 -or $cat.packages.survival.file -cne 'MySurvival.exe' -or -not $cat.packages.'survival-contract' -or -not $cat.packages.'survival-manifest'){throw 'My Survival managed contract is incomplete'}
$registry=Get-Content -LiteralPath (Join-Path $PSScriptRoot '../internal/catalog/managed-apps.json') -Raw | ConvertFrom-Json
$required=@($registry.apps | Where-Object { ($cat.installerIntegration -lt 22 -or -not $_.independentDistribution) -and [int]$_.sinceIntegration -le $cat.installerIntegration } | ForEach-Object {$_.id})
$commute=$cat.apps|Where-Object id -CEQ 'commute'
if(-not $commute.oidc -or $commute.route -cne '/commute' -or $commute.callback -cne '/commute/auth/callback' -or $commute.port -ne 9040 -or $cat.packages.commute.file -cne 'MyCommute.exe' -or -not $cat.packages.'commute-contract' -or -not $cat.packages.'commute-manifest'){throw 'Commute managed contract incomplete'}
$books=$cat.apps|Where-Object id -CEQ 'books'
if(-not $books.oidc -or $books.route -cne '/books' -or $books.callback -cne '/books/auth/callback' -or $books.port -ne 9029 -or $books.env.MYBOOKS_LIBRARY_ROOT -cne '${FILES}/My Books' -or $cat.packages.books.file -cne 'MyBooks.exe' -or -not $cat.packages.'books-contract' -or -not $cat.packages.'books-manifest'){throw 'Books managed storage, identity or owned payload contract is incomplete'}
$voice=$cat.apps|Where-Object id -CEQ 'voice'
if(-not $voice.oidc -or $voice.route -cne '/voice' -or $voice.callback -cne '/voice/auth/callback' -or $voice.port -ne 9028 -or $cat.packages.voice.file -cne 'MyVoice.exe' -or -not $cat.packages.'voice-contract' -or -not $cat.packages.'voice-manifest' -or -not $cat.packages.'voice-LICENSE' -or -not $cat.packages.'voice-NOTICE'){throw 'My Voice managed launch, authentication or owned payload is incomplete'}
foreach($id in $required){if(@($cat.apps|Where-Object id -CEQ $id).Count -ne 1){throw ('Organization app missing or duplicated: '+$id)}}
foreach($app in $cat.apps){if($app.source -notmatch '^https://github\.com/oneworkspacestudio/[A-Za-z0-9_.-]+(/|$)'){throw ('Non-organization source: '+$app.id)}}
foreach($id in @('calendar','contacts')){
 $app=$cat.apps|Where-Object id -eq $id
 $expected=@('--data',('${DATA}/'+$id),'--shared-data','${DATA}/shared','--listen','127.0.0.1:${PORT}','--origin','${ORIGIN}','--base',('/'+$id),'--services','${DATA}/shared/WorkspaceServices.exe','--no-browser')
 if(($app.args|ConvertTo-Json -Compress) -cne ($expected|ConvertTo-Json -Compress)){throw ('Incorrect launch arguments for '+$id)}
}
$mail=$cat.apps|Where-Object id -eq 'mail'
if($mail.env.WORKSPACE_MAIL_BACKEND -ne 'private'){throw 'The organization hosting bundle must preserve private Mail'}
if($cat.packages.studio.file -ne 'Studio.exe' -or -not $cat.packages.'studio-license' -or -not $cat.packages.'calendar-license'){throw 'Standalone Photo Editor or component licenses are missing'}
$notes=$cat.apps|Where-Object id -eq 'notes'
if($cat.packages.notes.file -ne 'MyNotes.exe' -or $notes.env.NOTES_PUBLIC_URL -cne '${ORIGIN}/notes' -or -not $cat.packages.'notes-LICENSE'){throw 'Notes executable, managed origin or license missing'}
$tube=$cat.apps|Where-Object id -eq 'my-tube'
$tubeArgs=@('--config','${DATA}/my-tube-settings.json','--no-browser','--port','${PORT}')
if($cat.packages.'my-tube'.file -cne 'MyTube.exe' -or -not $cat.packages.'my-tube-LICENSE' -or -not $cat.packages.'my-tube-NOTICE' -or -not $cat.packages.'my-tube-THIRD-PARTY-LICENSES.txt'){throw 'My Tube executable or licenses missing'}
if(-not $tube.oidc -or $tube.callback -cne '/my-tube/auth/callback' -or $tube.route -cne '/my-tube' -or -not $tube.stripPrefix -or $tube.env.MYTUBE_PUBLIC_URL -cne '${ORIGIN}/my-tube' -or $tube.env.MYTUBE_DATA_DIR -cne '${DATA}/my-tube' -or ($tube.args|ConvertTo-Json -Compress) -cne ($tubeArgs|ConvertTo-Json -Compress)){throw 'My Tube managed authentication, data or launch contract is incorrect'}
$vault=$cat.apps|Where-Object id -eq 'vault'
$vaultArgs=@('run','--data','${DATA}/my-vault','--listen','127.0.0.1:${PORT}','--no-browser')
if($cat.packages.vault.file -cne 'MyVault.exe' -or -not $cat.packages.'vault-LICENSE' -or -not $cat.packages.'vault-NOTICE' -or -not $cat.packages.'vault-THIRD-PARTY-LICENSES.txt'){throw 'My Vault launcher or licenses missing'}
if($vault.oidc -or $vault.callback -or $vault.depends -or $vault.stripPrefix -or $vault.route -cne '/vault' -or ($vault.args|ConvertTo-Json -Compress) -cne ($vaultArgs|ConvertTo-Json -Compress)){throw 'My Vault must retain independent authentication, storage and launcher-only integration'}
$hosting=$cat.apps|Where-Object id -eq 'hosting'
$hostingArgs=@('--data','${DATA}/my-hosting','--listen','127.0.0.1:${PORT}','--origin','${ORIGIN}/hosting','--no-browser')
if($cat.packages.hosting.file -cne 'MyHosting.exe' -or -not $cat.packages.'hosting-LICENSE' -or -not $cat.packages.'hosting-NOTICE' -or -not $cat.packages.'hosting-THIRD-PARTY-LICENSES.txt' -or -not $cat.packages.'hosting-compatibility.json'){throw 'My Hosting executable, attribution or integration contract missing'}
if(-not $hosting.oidc -or $hosting.callback -cne '/hosting/auth/callback' -or $hosting.route -cne '/hosting' -or -not $hosting.stripPrefix -or @($hosting.depends).Count -ne 1 -or $hosting.depends[0] -cne 'accounts' -or ($hosting.args|ConvertTo-Json -Compress) -cne ($hostingArgs|ConvertTo-Json -Compress)){throw 'My Hosting managed authentication, data or launch contract is incorrect'}
foreach($entry in @(@{id='aiservice';exe='AIService.exe';port=9042},@{id='tickets';exe='MyTickets.exe';port=9026},@{id='remote';exe='MyRemote.exe';port=9025},@{id='finance';exe='MyFinance.exe';port=9024},@{id='shield';exe='MyShield.exe';port=9022},@{id='push';exe='MyPush.exe';port=9021},@{id='my3d';exe='My3D.exe';port=9018},@{id='create';exe='MyCreate.exe';port=9017},@{id='maps';exe='Maps.exe';port=9015},@{id='meet';exe='Meet.exe';port=9016},@{id='clips';exe='MyClips.exe';port=9014},@{id='tasks';exe='MyTasks.exe';port=9008},@{id='pdf';exe='MyPDF.exe';port=9009},@{id='monitor';exe='MyMonitor.exe';port=9010},@{id='search';exe='MySearch.exe';port=9011},@{id='slicer';exe='MySlicer.exe';port=9012},@{id='social';exe='MySocial.exe';port=9013})){
 $app=$cat.apps|Where-Object id -CEQ $entry.id
 $expected=@('--data',('${DATA}/'+$entry.id),'--listen','127.0.0.1:${PORT}','--origin',('${ORIGIN}/'+$entry.id),'--no-browser')
 if($cat.packages.($entry.id).file -cne $entry.exe -or -not $app.oidc -or $app.route -cne ('/'+$entry.id) -or $app.callback -cne ('/'+$entry.id+'/auth/callback') -or -not $app.stripPrefix -or $app.port -ne $entry.port -or ($app.args|ConvertTo-Json -Compress) -cne ($expected|ConvertTo-Json -Compress)){throw ('Invalid four-app launch or identity contract: '+$entry.id)}
 foreach($notice in @('LICENSE','NOTICE','THIRD-PARTY-LICENSES.txt')){if(-not $cat.packages.($entry.id+'-'+$notice)){throw ('Missing attribution '+$entry.id+' '+$notice)}}
}
Write-Output ('Verified '+$required.Count+' organization app entries and launch arguments')

$news=$cat.apps|Where-Object id -CEQ 'news'
if(-not $news.oidc -or $news.route -cne '/news' -or $news.callback -cne '/news/auth/callback' -or $news.port -ne 9030 -or $cat.packages.news.file -cne 'MyNews.exe' -or -not $cat.packages.'news-contract' -or -not $cat.packages.'news-manifest'){throw 'News managed identity or payload contract is incomplete'}
