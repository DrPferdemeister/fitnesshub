import SwiftUI
import Combine

@main
struct FitnessHubApp: App {
    @StateObject private var session = AppSession(client: FitnessHubBackend.client)
    @Environment(\.scenePhase) private var scenePhase
    private let timer = Timer.publish(every: 15, on: .main, in: .common).autoconnect()

    var body: some Scene {
        WindowGroup {
            Group {
                switch session.phase {
                case .restoring:
                    VStack(spacing: 20) { HubLogo(); ProgressView("Sitzung wird geprüft …") }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                case .signedOut:
                    LoginView(session: session)
                case .signedIn(let account):
                    DashboardView(account: account, session: session,
                                  repository: SupabaseActivityRepository(client: FitnessHubBackend.client))
                        .id(account.id)
                        .simultaneousGesture(TapGesture().onEnded { session.interact() })
                        .simultaneousGesture(DragGesture(minimumDistance: 12).onEnded { _ in session.interact() })
                case .locked:
                    VStack(spacing: 20) {
                        HubLogo()
                        Image(systemName: "lock.shield").font(.largeTitle).foregroundStyle(HubTheme.accent)
                        Text("Sitzung gesperrt").font(.title2.bold())
                        Text(session.errorMessage ?? "Du wirst abgemeldet. Deine Daten bleiben ausgeblendet.")
                            .foregroundStyle(HubTheme.secondary).multilineTextAlignment(.center)
                        if session.errorMessage != nil {
                            Button("Abmeldung erneut versuchen") { Task { await session.signOut() } }
                                .buttonStyle(.borderedProminent)
                        } else { ProgressView() }
                    }
                    .padding(24).frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .background(HubTheme.background)
            .preferredColorScheme(.dark)
            .tint(HubTheme.accent)
            .overlay {
                // App-switcher privacy curtain; prevents exposing activity content in snapshots.
                if scenePhase != .active {
                    HubTheme.background.ignoresSafeArea().overlay { HubLogo() }
                }
            }
            .task { await session.observe() }
            .onReceive(timer) { _ in Task { await session.checkIdle() } }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active { Task { await session.checkIdle() } }
                else { session.persistInteraction() }
            }
        }
    }
}
