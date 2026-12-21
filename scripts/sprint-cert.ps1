using namespace System.Security.Cryptography
using namespace System.Security.Cryptography.X509Certificates
param([Parameter(Mandatory)][ipaddress]$Address,[switch]$Profiles)
$ErrorActionPreference = 'Stop'
if ($Address.ToString() -notmatch '^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)') {throw 'Private IPv4 only'}
$prefix = if($Profiles){'mobile'}else{'gps'}
$folder = Join-Path $env:LOCALAPPDATA "Fynway/$prefix-$Address"
if(Test-Path -LiteralPath $folder){throw 'This preview already has certificate files.'}
$start = [DateTimeOffset]::UtcNow.AddMinutes(-5)
$until = $start.AddDays(3)
$authority = [ECDsa]::Create([System.Security.Cryptography.ECCurve+NamedCurves]::nistP256)
$hostKey = [ECDsa]::Create([System.Security.Cryptography.ECCurve+NamedCurves]::nistP256)
try {
  $req = [CertificateRequest]::new("CN=Fynway Sprint 1 $Address",$authority,[HashAlgorithmName]::SHA256)
  $req.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($true,$true,0,$true))
  $req.CertificateExtensions.Add([X509KeyUsageExtension]::new([X509KeyUsageFlags]::KeyCertSign,$true))
  $req.CertificateExtensions.Add([X509SubjectKeyIdentifierExtension]::new($req.PublicKey,$false))
  $root = $req.CreateSelfSigned($start,$until)
  $leaf = [CertificateRequest]::new("CN=$Address",$hostKey,[HashAlgorithmName]::SHA256)
  $san=[SubjectAlternativeNameBuilder]::new()
  $san.AddIpAddress($Address)
  $leaf.CertificateExtensions.Add($san.Build())
  $leaf.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($false,$false,0,$true))
  $leaf.CertificateExtensions.Add([X509KeyUsageExtension]::new([X509KeyUsageFlags]::DigitalSignature,$true))
  $oids=[OidCollection]::new()
  [void]$oids.Add([Oid]::new('1.3.6.1.5.5.7.3.1'))
  $leaf.CertificateExtensions.Add([X509EnhancedKeyUsageExtension]::new($oids,$false))
  $cert=$leaf.Create($root,$start,$until,[RandomNumberGenerator]::GetBytes(16))
  [void][IO.Directory]::CreateDirectory($folder)
  [IO.File]::WriteAllBytes((Join-Path $folder 'Fynway-Sprint1.cer'), $root.RawData)
  [IO.File]::WriteAllText((Join-Path $folder 'site.pem'),$cert.ExportCertificatePem())
  [IO.File]::WriteAllText((Join-Path $folder 'site.key'),$hostKey.ExportPkcs8PrivateKeyPem())
  Write-Output "Public cert only: $folder\Fynway-Sprint1.cer"
  Write-Output $until.ToLocalTime()
} finally {
  if($cert){$cert.Dispose()}
  if($root){$root.Dispose()}
  $authority.Dispose()
  $hostKey.Dispose()
}
