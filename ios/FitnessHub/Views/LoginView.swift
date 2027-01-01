import SwiftUI

struct LoginView: View {
    @ObservedObject var session: AppSession
    @State private var email = ""
    @State private var password = ""

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                HubLogo()
                VStack(alignment: .leading, spacing: 6) {
                    Text("Willkommen zurück").font(.largeTitle.bold())
                    Text("Melde dich mit deinem bestehenden FitnessHub-Konto an.")
                        .foregroundStyle(HubTheme.secondary)
                }
                Panel {
                    Text("E-Mail").font(.subheadline.weight(.medium))
                    TextField("name@beispiel.de", text: $email)
                        .textContentType(.emailAddress).keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                        .padding(12).background(HubTheme.background, in: RoundedRectangle(cornerRadius: 8))
                        .accessibilityIdentifier("email")
                    Text("Passwort").font(.subheadline.weight(.medium))
                    SecureField("Passwort", text: $password)
                        .textContentType(.password)
                        .padding(12).background(HubTheme.background, in: RoundedRectangle(cornerRadius: 8))
                        .accessibilityIdentifier("password")
                    if let message = session.errorMessage {
                        Text(message).font(.footnote).foregroundStyle(.red)
                            .accessibilityIdentifier("authError")
                    }
                    Button {
                        let secret = password
                        password = ""
                        Task { await session.signIn(email: email, password: secret) }
                    } label: {
                        HStack {
                            if session.isBusy { ProgressView() }
                            Text(session.isBusy ? "Anmelden …" : "Anmelden").fontWeight(.semibold)
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 8)
                    }
                    .buttonStyle(.borderedProminent).tint(HubTheme.accent)
                    .disabled(session.isBusy || email.trimmingCharacters(in: .whitespaces).isEmpty || password.isEmpty)
                    .accessibilityIdentifier("login")
                }
                Link("Noch kein Konto? Registrierung im Web", destination: FitnessHubBackend.webURL)
                    .font(.subheadline)
                Text("Web und iPhone teilen dieselben Aktivitäten. Deine Zugangsdaten werden nicht in der App gespeichert.")
                    .font(.footnote).foregroundStyle(HubTheme.secondary)
            }
            .padding(24)
            .frame(maxWidth: 480)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(HubTheme.background)
    }
}
