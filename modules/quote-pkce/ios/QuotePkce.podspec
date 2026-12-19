Pod::Spec.new do |s|
  s.name = 'QuotePkce'
  s.version = '1.0.0'
  s.summary = 'PKCE for QuoteMe app authentication'
  s.author = 'QuoteMe'
  s.license = 'MIT'
  s.homepage = 'https://github.com/QuoteME-2025-LIKELION/Mobile'
  s.source = { git: s.homepage + '.git' }
  s.platforms = { ios: '16.4' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
end
