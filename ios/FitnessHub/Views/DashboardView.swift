import SwiftUI

struct EditorItem: Identifiable {
    let id: UUID
    let activity: Activity?
    init(_ activity: Activity? = nil) {
        self.activity = activity
        self.id = activity?.id ?? UUID()
    }
}

struct DashboardView: View {
    let account: Account
    @ObservedObject var session: AppSession
    @StateObject private var model: DashboardModel
    @Environment(\.scenePhase) private var scenePhase
    @State private var editor: EditorItem?
    @State private var deleteCandidate: Activity?
    @State private var tab = 0

    init(account: Account, session: AppSession, repository: any ActivityRepository) {
        self.account = account
        self.session = session
        _model = StateObject(wrappedValue: DashboardModel(userID: account.id, repository: repository))
    }

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack {
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        header
                        if !session.announcement.isEmpty {
                            Panel {
                                Label(session.announcement, systemImage: "megaphone")
                                    .font(.subheadline)
                            }
                        }
                        errorBanner
                        if model.hasLoaded {
                            metrics
                            calendar
                            dayDetails
                        } else if model.isBusy {
                            ProgressView("Aktivitäten werden geladen …")
                                .frame(maxWidth: .infinity, minHeight: 150)
                        } else {
                            Panel {
                                Text("Keine aktuellen Daten verfügbar").font(.headline)
                                Button("Neu laden") { Task { await model.refresh() } }
                                    .buttonStyle(.bordered)
                            }
                        }
                    }
                    .padding(16)
                }
                .refreshable { await refresh() }
                .background(HubTheme.background)
                .toolbar(.hidden, for: .navigationBar)
            }
            .tabItem { Label("Übersicht", systemImage: "square.grid.2x2") }
            .tag(0)

            NavigationStack {
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        errorBanner
                        Text("Deine Gewohnheiten").font(.title2.bold())
                        Text("Erstelle eigene Aktivitäten und verwalte ihre Farben.")
                            .foregroundStyle(HubTheme.secondary).font(.subheadline)
                        if !model.hasLoaded {
                            Button("Aktivitäten laden") { Task { await model.refresh() } }
                                .buttonStyle(.bordered).disabled(model.isBusy)
                        } else if model.data.activities.isEmpty {
                            Panel {
                                Text("Noch keine Aktivitäten").font(.headline)
                                Text("Erstelle deine erste Aktivität.").foregroundStyle(HubTheme.secondary)
                            }
                        } else {
                            ForEach(model.data.activities) { activity in
                                Panel {
                                    HStack {
                                        Circle().fill(HubTheme.color(activity.color)).frame(width: 14, height: 14)
                                        Text(activity.name).fontWeight(.medium)
                                        Spacer()
                                        Menu {
                                            Button("Bearbeiten", systemImage: "pencil") { editor = EditorItem(activity) }
                                            Button("Löschen", systemImage: "trash", role: .destructive) {
                                                deleteCandidate = activity
                                            }
                                        } label: {
                                            Image(systemName: "ellipsis.circle")
                                                .font(.title2).frame(width: 44, height: 44)
                                        }
                                        .disabled(model.isBusy)
                                        .accessibilityLabel("Aktionen für " + activity.name)
                                    }
                                }
                            }
                        }
                        Button {
                            editor = EditorItem()
                        } label: {
                            Label("Neue Aktivität", systemImage: "plus").frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(model.isBusy || !model.hasLoaded)
                    }.padding(16)
                }
                .refreshable { await refresh() }
                .background(HubTheme.background)
                .navigationTitle("Aktivitäten")
            }
            .tabItem { Label("Aktivitäten", systemImage: "checklist") }.tag(1)

            NavigationStack {
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        Panel {
                            Label("Angemeldetes Konto", systemImage: "person.crop.circle")
                                .font(.headline)
                            Text(account.email.isEmpty ? "FitnessHub" : account.email)
                                .foregroundStyle(HubTheme.secondary)
                        }
                        Panel {
                            Label("Sicherheit", systemImage: "lock.shield").font(.headline)
                            Text("Automatische lokale Abmeldung nach 30 Minuten Inaktivität. Andere Geräte bleiben angemeldet.")
                                .foregroundStyle(HubTheme.secondary)
                        }
                        Panel {
                            Label("Web-App", systemImage: "globe").font(.headline)
                            Text("Trainingslog, Übungen, Pläne, Community und Administration sind weiterhin im Web verfügbar.")
                                .foregroundStyle(HubTheme.secondary).font(.subheadline)
                            Link("FitnessHub im Browser öffnen", destination: FitnessHubBackend.webURL)
                        }
                        Button(role: .destructive) {
                            Task { await session.signOut() }
                        } label: {
                            Label("Abmelden", systemImage: "rectangle.portrait.and.arrow.right")
                                .frame(maxWidth: .infinity)
                        }.buttonStyle(.bordered)
                    }.padding(16)
                }
                .background(HubTheme.background)
                .navigationTitle("Profil")
            }
            .tabItem { Label("Profil", systemImage: "person.crop.circle") }.tag(2)
        }
        .task { await refresh() }
        .onChange(of: tab) { _, _ in session.interact() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { Task { await refresh() } }
        }
        .sheet(item: $editor) { item in
            ActivityEditor(item: item, model: model)
                .presentationDragIndicator(.visible)
        }
        .alert("Aktivität endgültig löschen?", isPresented: Binding(
            get: { deleteCandidate != nil },
            set: { if !$0 { deleteCandidate = nil } }
        ), presenting: deleteCandidate) { activity in
            Button("Löschen", role: .destructive) {
                deleteCandidate = nil
                Task { await model.delete(activity) }
            }
            Button("Abbrechen", role: .cancel) { deleteCandidate = nil }
        } message: { activity in
            Text("„" + activity.name + "“ und alle zugehörigen Check-ins werden auf allen Geräten gelöscht.")
        }
    }

    private func refresh() async {
        async let snapshot: Void = model.refresh()
        async let banner: Void = session.refreshAnnouncement(for: account)
        _ = await (snapshot, banner)
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                HubLogo()
                Spacer()
                Button {
                    Task { await refresh() }
                } label: {
                    if model.isBusy { ProgressView() }
                    else { Image(systemName: "arrow.clockwise").font(.title3).frame(width: 44, height: 44) }
                }
                .disabled(model.isBusy)
                .accessibilityLabel("Aktualisieren")
            }
            Text("Übersicht").font(.largeTitle.bold())
            Text("Dein persönlicher Fortschritt").foregroundStyle(HubTheme.secondary)
        }
    }

    @ViewBuilder private var errorBanner: some View {
        if let message = model.errorMessage {
            Panel {
                Label(message, systemImage: "exclamationmark.triangle")
                    .font(.subheadline).foregroundStyle(.orange)
                Button("Aktualisieren") { Task { await refresh() } }.disabled(model.isBusy)
            }
        }
    }

    private var metrics: some View {
        HStack(spacing: 10) {
            Panel {
                Text("Erledigt am Tag").font(.caption).foregroundStyle(HubTheme.secondary)
                Text("\(model.data.completed(model.selectedDay)) / \(model.data.activities.count)")
                    .font(.title2.bold()).monospacedDigit().foregroundStyle(HubTheme.accent)
            }
            Panel {
                Text("Aktive Tage im Monat").font(.caption).foregroundStyle(HubTheme.secondary)
                Text("\(model.data.activeDays)").font(.title2.bold()).monospacedDigit()
            }
        }
    }

    private var calendar: some View {
        Panel {
            HStack {
                Text("Aktivitätskalender").font(.headline)
                Spacer()
                Button {
                    editor = EditorItem()
                } label: {
                    Image(systemName: "plus.circle.fill").font(.title2).frame(width: 44, height: 44)
                }
                .disabled(model.isBusy)
                .accessibilityLabel("Aktivität hinzufügen")
            }
            HStack {
                Button { Task { await model.changeMonth(-1) } } label: {
                    Image(systemName: "chevron.left").frame(width: 44, height: 44)
                }.accessibilityLabel("Vorheriger Monat").disabled(model.isBusy)
                Spacer()
                Text(model.month.title).font(.subheadline.bold())
                Spacer()
                Button { Task { await model.changeMonth(1) } } label: {
                    Image(systemName: "chevron.right").frame(width: 44, height: 44)
                }.accessibilityLabel("Nächster Monat")
                    .disabled(model.isBusy || model.month.first >= MonthWindow(containing: Date()).first)
            }
            HStack(alignment: .top, spacing: 8) {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Aktivität").font(.caption).foregroundStyle(HubTheme.secondary)
                        .frame(height: 44)
                    Text("Training").font(.caption).frame(height: 44)
                    ForEach(model.data.activities) { a in
                        Text(a.name).font(.caption).lineLimit(1)
                            .frame(height: 44, alignment: .leading)
                            .accessibilityHidden(true)
                    }
                }
                .frame(width: 90, alignment: .leading)
                ScrollViewReader { reader in
                    ScrollView(.horizontal, showsIndicators: true) {
                        LazyHStack(alignment: .top, spacing: 0) {
                            ForEach(model.month.days, id: \.self) { day in
                                VStack(spacing: 0) {
                                    Button {
                                        model.selectDay(day)
                                    } label: {
                                        Text(String(day.suffix(2)))
                                            .font(.caption.monospacedDigit().weight(.semibold))
                                            .foregroundStyle(day == model.selectedDay ? HubTheme.accent : HubTheme.secondary)
                                            .frame(width: 44, height: 44)
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityLabel("Tag " + day)
                                    .accessibilityAddTraits(day == model.selectedDay ? .isSelected : [])
                                    Button {
                                        model.selectDay(day)
                                    } label: {
                                        CalendarBlock(done: !model.data.workoutsOn(day).isEmpty,
                                                      color: HubTheme.accent, selected: day == model.selectedDay)
                                    }.buttonStyle(.plain)
                                        .accessibilityLabel("Training am " + day)
                                        .accessibilityValue(model.data.workoutsOn(day).isEmpty ? "Kein Training" : "Erfasst")
                                    ForEach(model.data.activities) { a in
                                        Button {
                                            model.selectDay(day)
                                            Task { await model.toggle(a, day: day) }
                                        } label: {
                                            CalendarBlock(done: model.data.hasCheckin(a.id, day),
                                                          color: HubTheme.color(a.color),
                                                          selected: day == model.selectedDay)
                                        }
                                        .buttonStyle(.plain)
                                        .disabled(model.isBusy || day > MonthWindow.dayKey())
                                        .accessibilityLabel(a.name + " am " + day)
                                        .accessibilityValue(model.data.hasCheckin(a.id, day) ? "Erledigt" : "Offen")
                                    }
                                }
                                .id(day)
                            }
                        }
                    }
                    .onAppear { reader.scrollTo(model.selectedDay, anchor: .center) }
                    .onChange(of: model.selectedDay) { _, day in
                        reader.scrollTo(day, anchor: .center)
                    }
                }
            }
            HStack {
                Label("Erledigt", systemImage: "checkmark.square.fill").foregroundStyle(HubTheme.accent)
                Spacer()
                Button("Heute") { Task { await model.goToday() } }.disabled(model.isBusy)
            }.font(.caption)
            Text("Horizontal scrollen. Tippe auf einen Block zum Abhaken; Training stammt aus deinem Trainingslog.")
                .font(.caption).foregroundStyle(HubTheme.secondary)
        }
    }

    private var dayDetails: some View {
        Panel {
            Text("Aktivitäten · " + model.selectedDay.split(separator: "-").reversed().joined(separator: "."))
                .font(.headline)
            if model.data.activities.isEmpty {
                Text("Noch keine Aktivitäten angelegt.").foregroundStyle(HubTheme.secondary)
                Button("Erste Aktivität erstellen") { editor = EditorItem() }.disabled(model.isBusy)
            }
            ForEach(model.data.activities) { a in
                Button {
                    Task { await model.toggle(a, day: model.selectedDay) }
                } label: {
                    HStack {
                        Circle().fill(HubTheme.color(a.color)).frame(width: 12, height: 12)
                        Text(a.name).foregroundStyle(.primary)
                        Spacer()
                        Image(systemName: model.data.hasCheckin(a.id, model.selectedDay) ? "checkmark.circle.fill" : "circle")
                            .font(.title2).foregroundStyle(model.data.hasCheckin(a.id, model.selectedDay) ? HubTheme.color(a.color) : HubTheme.secondary)
                    }.frame(minHeight: 44)
                }.buttonStyle(.plain)
                    .disabled(model.isBusy || model.selectedDay > MonthWindow.dayKey())
                    .accessibilityValue(model.data.hasCheckin(a.id, model.selectedDay) ? "Erledigt" : "Offen")
            }
            Divider()
            let workouts = model.data.workoutsOn(model.selectedDay)
            Label("\(workouts.count) Trainingseinheiten · \(workouts.reduce(0) { $0 + $1.minutes }) Min.",
                  systemImage: "dumbbell")
                .font(.subheadline).foregroundStyle(HubTheme.secondary)
        }
    }
}

struct CalendarBlock: View {
    let done: Bool
    let color: Color
    let selected: Bool
    var body: some View {
        RoundedRectangle(cornerRadius: 5)
            .fill(done ? color : HubTheme.emptyCell)
            .overlay {
                RoundedRectangle(cornerRadius: 5).stroke(selected ? HubTheme.accent : Color.clear, lineWidth: 1.5)
            }
            .overlay {
                if done { Image(systemName: "checkmark").font(.caption.bold()).foregroundStyle(.white) }
            }
            .frame(width: 34, height: 34)
            .frame(width: 44, height: 44)
            .contentShape(Rectangle())
    }
}
