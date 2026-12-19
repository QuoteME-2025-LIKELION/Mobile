import CryptoKit
import ExpoModulesCore
import Foundation
import Security

public class QuotePkceModule: Module {
  public func definition() -> ModuleDefinition {
    Name("QuotePkce")
    AsyncFunction("createAsync") { () throws -> [String: String] in
      try createPkce()
    }
  }
}

private func base64URL(_ data: Data) -> String {
  data.base64EncodedString()
    .replacingOccurrences(of: "+", with: "-")
    .replacingOccurrences(of: "/", with: "_")
    .replacingOccurrences(of: "=", with: "")
}

func createPkce() throws -> [String: String] {
  var bytes = [UInt8](repeating: 0, count: 32)
  let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
  guard status == errSecSuccess else {
    throw NSError(domain: NSOSStatusErrorDomain, code: Int(status))
  }
  let verifier = base64URL(Data(bytes))
  let digest = SHA256.hash(data: Data(verifier.utf8))
  return ["verifier": verifier, "challenge": base64URL(Data(digest))]
}
