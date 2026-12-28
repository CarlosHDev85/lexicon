import Foundation
import Security
import CryptoKit

typealias JSON = [String: Any]
enum Failure: String, Error {
    case invalid, missing, storage, key, rejected, network, permission, exclude, unavailable
}

enum Provider: String {
    case openai, anthropic
    var model: String { self == .openai ? "gpt-6-luna" : "claude-haiku-5-5" }

    func accepts(_ key: String) -> Bool {
        key.count >= 12 && key.hasPrefix("sk-") && key.utf8.allSatisfy { (33...126).contains($0) }
            && (key.hasPrefix("sk-ant-") == (self == .anthropic))
    }

    // Same usage fields and standard rates as src/provider.rs. Unknown costs pause the session.
    func cost(_ data: JSON) -> Double? {
        guard data["model"] as? String == model, let usage = data["usage"] as? JSON,
              let input = usage["input_tokens"] as? Int, let output = usage["output_tokens"] as? Int,
              input >= 0, output >= 0 else { return nil }
        let prompt: Double, completion: Double
        switch self {
        case .openai:
            guard let details = usage["input_tokens_details"] as? JSON,
                  let cached = details["cached_tokens"] as? Int else { return nil }
            let writes = details["cache_write_tokens"] as? Int ?? 0
            guard cached >= 0, writes >= 0, cached <= input, writes <= input - cached else { return nil }
            let base = Double(input-cached-writes)*0.10 + Double(cached)*0.01 + Double(writes)*0.125
            prompt = base * (input > 272000 ? 2 : 1)
            completion = Double(output) * (input > 272000 ? 0.75 : 0.50)
        case .anthropic:
            let cached = usage["cache_read_input_tokens"] as? Int ?? 0
            let writes = usage["cache_creation_input_tokens"] as? Int ?? 0
            let creation = usage["cache_creation"] as? JSON
            let short = creation?["ephemeral_5m_input_tokens"] as? Int ?? 0
            let long = creation?["ephemeral_1h_input_tokens"] as? Int ?? 0
            guard cached >= 0, writes >= 0, short >= 0, long >= 0, writes-short == long else { return nil }
            let factor = Double(input)+Double(cached)+Double(writes) > 100000 ? 5.0 : 1.0
            prompt = (Double(input)*0.10 + Double(cached)*0.01 + Double(short)*0.125 + Double(long)*0.20)*factor
            completion = Double(output)*0.50*factor
        }
        return (prompt + completion)/1_000_000
    }

    // Keep the same Office contract as src/provider.rs. WebKit gives us an untyped dictionary.
    private func promptName(_ stream: JSON?, hasImage: Bool) throws -> String {
        guard let stream else { return "words" }
        guard stream["mood"] as? String == "office" else {
            guard stream["office"] == nil else { throw Failure.invalid }
            return "stream"
        }
        let fields = ["goal", "criteria", "progress", "next"]
        guard stream.count == 4, (stream["voices"] as? [String])?.isEmpty == true,
              let feature = stream["feature"] as? NSNumber,
              CFGetTypeID(feature) == CFBooleanGetTypeID(), !feature.boolValue,
              let office = stream["office"] as? JSON, office.count == fields.count + 3,
              fields.allSatisfy({ key in
                  guard let value = office[key] as? String else { return false }
                  return value.utf16.count <= 240
              }),
              let recent = office["recent"] as? [String], recent.count <= 3,
              recent.allSatisfy({ $0.utf16.count <= 180 }),
              let intent = office["intent"] as? String,
              ["observe","question","review","phrase"].contains(intent),
              let source = office["source"] as? String,
              (hasImage ? ["window","both"] : ["text","voice"]).contains(source)
        else { throw Failure.invalid }
        return "office"
    }

    func payload(_ args: JSON) throws -> JSON {
        var text = args["text"] as? String ?? ""
        let jpeg = args["jpeg"] as? String
        guard !text.isEmpty || jpeg != nil else { throw Failure.invalid }
        let stream = args["stream"] as? JSON
        let project = args["project"] as? Bool ?? false
        guard !project || (stream == nil && jpeg == nil) else { throw Failure.invalid }
        let path = project ? "project" : try promptName(stream, hasImage:jpeg != nil)
        guard let url = Bundle.main.url(forResource: path, withExtension: "txt", subdirectory: "prompts")
            else { throw Failure.unavailable }
        let instructions = try String(contentsOf: url, encoding: .utf8)
        if var context = stream {
            context["text"] = text
            text = String(decoding: try JSONSerialization.data(withJSONObject: context), as: UTF8.self)
        }
        var content: [JSON] = []
        if !text.isEmpty { content.append(["type": self == .openai ? "input_text" : "text", "text": text]) }
        if let jpeg {
            if self == .openai {
                content.append(["type":"input_image", "image_url":"data:image/jpeg;base64,"+jpeg])
            } else {
                content.append(["type":"image", "source":["type":"base64", "media_type":"image/jpeg", "data":jpeg]])
            }
        }
        let messages: [JSON] = [["role":"user", "content":content]]
        if self == .openai {
            return ["model":model, "store":false, "reasoning":["effort":"none"], "max_output_tokens":project ? 2400 : 600,
                    "instructions":instructions, "input":messages]
        }
        var system: Any = instructions
        if stream != nil {
            system = [["type":"text", "text":instructions, "cache_control":["type":"ephemeral"]]]
        }
        return ["model":model, "thinking":["type":"disabled"], "max_tokens":project ? 2400 : 600, "system":system, "messages":messages]
    }

    func result(_ data: JSON) -> JSON {
        let message = (data["output"] as? [JSON])?.first { $0["type"] as? String == "message" } ?? data
        let blocks = message["content"] as? [JSON] ?? []
        let reply = blocks.compactMap { $0["text"] as? String }.first ?? ""
        return ["reply":reply, "usd":cost(data) as Any? ?? NSNull()]
    }
}

struct Keychain {
    let service: String
    private func query(_ provider: Provider) -> JSON {
        [kSecClass as String:kSecClassGenericPassword, kSecAttrService as String:service,
         kSecAttrAccount as String:provider.rawValue]
    }

    func read(_ provider: Provider) throws -> String? {
        var params = query(provider)
        params[kSecReturnData as String] = true
        var item: CFTypeRef?
        let status = SecItemCopyMatching(params as CFDictionary, &item)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = item as? Data, let value = String(data:data, encoding:.utf8)
        else { throw Failure.storage }
        return value
    }

    func save(_ key: String, for provider: Provider) throws {
        let params = query(provider)
        let attrs: JSON = [kSecValueData as String:Data(key.utf8),
                           kSecAttrAccessible as String:kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        var status = SecItemUpdate(params as CFDictionary, attrs as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(params.merging(attrs) { _, new in new } as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw Failure.storage }
    }

    func remove(_ provider: Provider) throws {
        let status = SecItemDelete(query(provider) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw Failure.storage }
    }
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

actor Accounts {
    private let keys = Keychain(service:"dev.lexicon.companion.api")
    private var active: (provider:Provider, key:String, id:String)?

    func manage(_ command: String, _ args: JSON) throws -> Any {
        let name = args["provider"] as? String
        if command == "configure" {
            active = nil
            if name == "local" { return NSNull() }
        }
        guard let provider = Provider(rawValue:name ?? "") else { throw Failure.invalid }
        switch command {
        case "saved_key": return try keys.read(provider) != nil
        case "forget_key":
            try keys.remove(provider)
            let used = active?.provider == provider
            if used { active = nil }
            return used
        case "configure":
            let supplied = args["key"] as? String ?? ""
            guard let key = try supplied.isEmpty ? keys.read(provider) : supplied else { throw Failure.missing }
            guard provider.accepts(key) else { throw Failure.invalid }
            if !supplied.isEmpty { try keys.save(key, for:provider) }
            let id = SHA256.hash(data:Data(key.utf8)).prefix(8).map { String(format:"%02x",$0) }.joined()
            active = (provider,key,id)
            return ["id":id, "model":provider.model]
        default: throw Failure.invalid
        }
    }

    func consult(_ args: JSON) async throws -> JSON {
        guard let account = active, account.id == args["id"] as? String else { throw Failure.key }
        let openAI = account.provider == .openai
        let url = URL(string:openAI ? "https://api.openai.com/v1/responses" : "https://api.anthropic.com/v1/messages")!
        var request = URLRequest(url:url, timeoutInterval:40)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField:"Content-Type")
        if openAI {
            request.setValue("Bearer "+account.key, forHTTPHeaderField:"Authorization")
        } else {
            request.setValue(account.key, forHTTPHeaderField:"x-api-key")
            request.setValue("2026-10-21", forHTTPHeaderField:"anthropic-version")
        }
        request.httpBody = try JSONSerialization.data(withJSONObject:account.provider.payload(args))
        let session = URLSession(configuration:.ephemeral)
        defer { session.invalidateAndCancel() }
        let (data, response) = try await session.data(for:request, delegate:NoRedirect())
        guard let status = (response as? HTTPURLResponse)?.statusCode else { throw Failure.network }
        if (400...499).contains(status) { throw Failure.rejected }
        guard (200...299).contains(status), let json = try JSONSerialization.jsonObject(with:data) as? JSON
        else { throw Failure.network }
        return account.provider.result(json)
    }
}
