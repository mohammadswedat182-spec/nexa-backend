import Foundation

public struct NexaSession: Decodable, Sendable {
    public let accessToken: String
    public let refreshToken: String
    public let tokenType: String
    public let expiresIn: Int
}

public struct NexaUser: Decodable, Sendable {
    public let id: String
    public let email: String
}

public struct NexaProject: Decodable, Sendable {
    public let id: String
    public let name: String
    public let slug: String
}

public struct NexaDocument<T: Decodable & Sendable>: Decodable, Sendable {
    public let id: String
    public let collection: String
    public let data: T
    public let createdAt: String
    public let updatedAt: String
}

public enum NexaError: Error {
    case invalidResponse
    case httpError(Int, String)
}

public final class NexaClient: @unchecked Sendable {
    private let baseURL: URL
    private let session: URLSession
    private let lock = NSLock()
    private var token: String?

    public init(baseURL: URL, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session
    }

    public var accessToken: String? {
        get { lock.lock(); defer { lock.unlock() }; return token }
        set { lock.lock(); defer { lock.unlock() }; token = newValue }
    }

    public func register(email: String, password: String) async throws -> NexaSession {
        try await authenticate("register", email: email, password: password)
    }

    public func login(email: String, password: String) async throws -> NexaSession {
        try await authenticate("login", email: email, password: password)
    }

    public func refresh(refreshToken: String) async throws -> NexaSession {
        let result: NexaSession = try await send("POST", "/auth/refresh", body: ["refreshToken": refreshToken])
        accessToken = result.accessToken
        return result
    }

    public func me() async throws -> NexaUser {
        try await send("GET", "/auth/me")
    }

    public func projects() async throws -> [NexaProject] {
        try await send("GET", "/projects")
    }

    public func createProject(name: String, slug: String, description: String? = nil) async throws -> NexaProject {
        var body: [String: Any] = ["name": name, "slug": slug]
        if let description { body["description"] = description }
        return try await send("POST", "/projects", body: body)
    }

    public func listDocuments<T: Decodable & Sendable>(projectId: String, collection: String, as: T.Type) async throws -> [NexaDocument<T>] {
        try await send("GET", "/projects/\(path(projectId))/data/\(path(collection))")
    }

    public func createDocument<T: Encodable & Sendable>(projectId: String, collection: String, data: T) async throws -> Data {
        let payload = try JSONEncoder().encode(AnyEncodable(data))
        let json = try JSONSerialization.jsonObject(with: payload)
        return try await sendRaw("POST", "/projects/\(path(projectId))/data/\(path(collection))", body: try JSONSerialization.data(withJSONObject: ["data": json]))
    }

    private func authenticate(_ action: String, email: String, password: String) async throws -> NexaSession {
        let result: NexaSession = try await send("POST", "/auth/\(action)", body: ["email": email, "password": password])
        accessToken = result.accessToken
        return result
    }

    private func send<T: Decodable>(_ method: String, _ path: String, body: [String: Any]? = nil) async throws -> T {
        let data = try await sendRaw(method, path, body: body.flatMap { try? JSONSerialization.data(withJSONObject: $0) })
        return try JSONDecoder().decode(T.self, from: data)
    }

    private func sendRaw(_ method: String, _ path: String, body: Data? = nil) async throws -> Data {
        let url = URL(string: baseURL.absoluteString.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + path)!
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.httpBody = body
        if body != nil { request.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        if let token = accessToken { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw NexaError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else {
            throw NexaError.httpError(http.statusCode, String(data: data, encoding: .utf8) ?? "")
        }
        return data
    }

    private func path(_ value: String) -> String {
        value.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed.subtracting(CharacterSet(charactersIn: "/"))) ?? value
    }
}

private struct AnyEncodable: Encodable {
    private let encodeValue: (Encoder) throws -> Void
    init<T: Encodable>(_ value: T) { encodeValue = value.encode }
    func encode(to encoder: Encoder) throws { try encodeValue(encoder) }
}
