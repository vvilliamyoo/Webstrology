<script lang="ts">
  import { onMount } from 'svelte';
  import type { AppData, CachedHoroscope, HoroscopePeriod, Profile, PlaceSelection } from './lib/models';
  import { createEmptyData, loadAppData, saveAppData, cacheKey, validateAppData } from './lib/storage';
  import { searchPlaces } from './lib/geocoding';
  import { calculateNatalChart, formatLongitude } from './lib/astrology';
  import { generateHoroscope } from './lib/horoscope';
  import ChartWheel from './lib/components/ChartWheel.svelte';
  import { isValidDateString } from './lib/time';

  let data: AppData = createEmptyData();
  let storageError = '';
  let route = 'profile';
  let deletingProfile: Profile | null = null;
  let editingProfile: Profile | null = null;
  let profileDialog: HTMLDialogElement;
  let deleteDialog: HTMLDialogElement;
  let clearDialog: HTMLDialogElement;
  let statusMessage = '';

  let formName = '';
  let formBirthDate = '';
  let formBirthTime = '';
  let formPlaceQuery = '';
  let placeResults: PlaceSelection[] = [];
  let selectedPlace: PlaceSelection | null = null;
  let manualPlace = false;
  let manualPlaceName = '';
  let manualLatitude = '';
  let manualLongitude = '';
  let manualTimezone = 'UTC';
  let placeLoading = false;
  let placeError = '';
  let formError = '';
  let searchTimer: number | undefined;
  let horoscopeStatus = '';

  onMount(() => {
    const loaded = loadAppData();
    data = loaded.data;
    storageError = loaded.error ?? '';
    applyTheme();
    syncRoute();
    window.addEventListener('hashchange', syncRoute);
    return () => window.removeEventListener('hashchange', syncRoute);
  });

  function syncRoute() {
    const next = location.hash.replace(/^#\/?/, '') || 'profile';
    route = ['profile', 'chart', 'horoscope', 'settings'].includes(next) ? next : 'profile';
    if (route === 'horoscope') horoscopeReading = null;
  }

  function navigate(next: string) {
    location.hash = `/${next}`;
    if (next === 'horoscope') horoscopeReading = null;
  }

  function persist(nextMessage = '') {
    const error = saveAppData(data);
    storageError = error ?? '';
    if (!error) {
      if (nextMessage) statusMessage = nextMessage;
    }
  }

  function applyTheme() {
    const theme = data.preferences.theme;
    const resolved = theme === 'system'
      ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : theme;
    document.documentElement.dataset.theme = resolved;
  }

  $: activeProfile = data.profiles.find((profile) => profile.id === data.activeProfileId) ?? null;
  $: natalChart = activeProfile ? calculateNatalChart(activeProfile) : null;

  function openCreate() {
    editingProfile = null;
    formName = '';
    formBirthDate = '';
    formBirthTime = '';
    formPlaceQuery = '';
    placeResults = [];
    selectedPlace = null;
    manualPlace = false;
    manualPlaceName = '';
    manualLatitude = '';
    manualLongitude = '';
    manualTimezone = 'UTC';
    placeError = '';
    formError = '';
    profileDialog.showModal();
  }

  function openEdit(profile: Profile) {
    editingProfile = profile;
    formName = profile.name;
    formBirthDate = profile.birthDate;
    formBirthTime = profile.birthTime ?? '';
    formPlaceQuery = `${profile.place.name}${profile.place.admin1 ? `, ${profile.place.admin1}` : ''}${profile.place.country ? `, ${profile.place.country}` : ''}`;
    selectedPlace = profile.place;
    manualPlace = false;
    manualPlaceName = '';
    manualLatitude = '';
    manualLongitude = '';
    manualTimezone = 'UTC';
    placeResults = [];
    placeError = '';
    formError = '';
    profileDialog.showModal();
  }

  function closeProfileDialog() {
    profileDialog.close();
  }

  function schedulePlaceSearch() {
    window.clearTimeout(searchTimer);
    placeError = '';
    if (formPlaceQuery.trim().length < 2) {
      placeResults = [];
      return;
    }
    searchTimer = window.setTimeout(async () => {
      placeLoading = true;
      try {
        placeResults = await searchPlaces(formPlaceQuery);
      } catch (error) {
        placeResults = [];
        placeError = error instanceof Error ? error.message : 'Place search failed.';
      } finally {
        placeLoading = false;
      }
    }, 350);
  }

  function selectPlace(place: PlaceSelection) {
    selectedPlace = place;
    formPlaceQuery = `${place.name}${place.admin1 ? `, ${place.admin1}` : ''}${place.country ? `, ${place.country}` : ''}`;
    placeResults = [];
  }

  function saveProfile(event: SubmitEvent) {
    event.preventDefault();
    formError = '';
    if (!formName.trim()) {
      formError = 'Enter a profile name.';
      return;
    }
    if (!isValidDateString(formBirthDate)) {
      formError = 'Enter a valid birth date.';
      return;
    }
    if (formBirthTime && !/^\d{2}:\d{2}$/.test(formBirthTime)) {
      formError = 'Enter a birth time in hours and minutes.';
      return;
    }
    let placeToSave = selectedPlace;
    if (manualPlace) {
      const latitude = Number(manualLatitude);
      const longitude = Number(manualLongitude);
      if (!manualPlaceName.trim()) {
        formError = 'Enter a place name.';
        return;
      }
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
        formError = 'Latitude must be between -90 and 90.';
        return;
      }
      if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        formError = 'Longitude must be between -180 and 180.';
        return;
      }
      if (!manualTimezone.trim()) {
        formError = 'Enter an IANA timezone, for example America/Chicago.';
        return;
      }
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: manualTimezone.trim() }).format(new Date());
      } catch {
        formError = 'Enter a valid IANA timezone.';
        return;
      }
      placeToSave = {
        name: manualPlaceName.trim(),
        latitude,
        longitude,
        timezone: manualTimezone.trim(),
      };
    }
    if (!placeToSave) {
      formError = 'Select a place search result or enter exact coordinates.';
      return;
    }
    const now = new Date().toISOString();
    if (editingProfile) {
      data.profiles = data.profiles.map((profile) => profile.id === editingProfile!.id
        ? { ...profile, name: formName.trim(), birthDate: formBirthDate, birthTime: formBirthTime || undefined, place: placeToSave, updatedAt: now }
        : profile);
    } else {
      const profile: Profile = {
        id: crypto.randomUUID(),
        name: formName.trim(),
        birthDate: formBirthDate,
        birthTime: formBirthTime || undefined,
        place: placeToSave,
        createdAt: now,
        updatedAt: now,
      };
      data.profiles = [...data.profiles, profile];
      data.activeProfileId = profile.id;
    }
    persist(editingProfile ? 'Profile updated.' : 'Profile created.');
    profileDialog.close();
  }

  function activateProfile(profile: Profile) {
    data.activeProfileId = profile.id;
    persist(`Active profile changed to ${profile.name}.`);
  }

  function requestDelete(profile: Profile) {
    deletingProfile = profile;
    deleteDialog.showModal();
  }

  function confirmDelete() {
    if (!deletingProfile) return;
    const id = deletingProfile.id;
    data.profiles = data.profiles.filter((profile) => profile.id !== id);
    if (data.activeProfileId === id) data.activeProfileId = data.profiles[0]?.id ?? null;
    for (const key of Object.keys(data.horoscopeCache)) {
      if (key.startsWith(`${id}:`)) delete data.horoscopeCache[key];
    }
    persist('Profile deleted.');
    deletingProfile = null;
    deleteDialog.close();
  }

  let now = new Date();
  let horoscopePeriod: HoroscopePeriod = 'daily';
  let horoscopeReading: CachedHoroscope | null = null;

  function periodKey(period: HoroscopePeriod) {
    if (!activeProfile) return '';
    const key = generateHoroscope(activeProfile, period, now).periodKey;
    return key;
  }

  function getHoroscope(period: HoroscopePeriod, refresh = false) {
    if (!activeProfile) return;
    const key = periodKey(period);
    const cache = cacheKey(activeProfile.id, period, key);
    if (!refresh && data.horoscopeCache[cache]) {
      horoscopeStatus = 'Showing a locally cached reading.';
      return data.horoscopeCache[cache];
    }
    const reading = generateHoroscope(activeProfile, period, now);
    data.horoscopeCache[cache] = reading;
    persist();
    horoscopeStatus = refresh ? 'Generated a fresh local reading.' : 'Generated a local rule-based reading.';
    return reading;
  }

  $: if (route === 'horoscope' && activeProfile && !horoscopeReading) {
    horoscopeReading = getHoroscope(horoscopePeriod);
  }

  function setHoroscopePeriod(period: HoroscopePeriod) {
    horoscopePeriod = period;
    horoscopeReading = getHoroscope(period);
  }

  function refreshHoroscope() {
    horoscopeReading = getHoroscope(horoscopePeriod, true);
  }

  function setTheme(theme: AppData['preferences']['theme']) {
    data.preferences.theme = theme;
    applyTheme();
    persist('Theme preference saved.');
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'webstrology-data.json';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importData(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!validateAppData(parsed)) {
        storageError = 'Import rejected: the JSON does not match Webstrology data format version 1.';
        input.value = '';
        return;
      }
      data = parsed;
      persist('Imported data replaced the current browser record.');
      applyTheme();
    } catch (error) {
      storageError = error instanceof Error ? `Import could not be read: ${error.message}` : 'Import could not be read.';
    } finally {
      input.value = '';
    }
  }

  function confirmClear() {
    const empty = createEmptyData();
    try {
      localStorage.removeItem('webstrology:v1');
      data = empty;
      applyTheme();
      storageError = '';
      statusMessage = 'All local Webstrology data was deleted.';
    } catch (error) {
      storageError = error instanceof Error ? `Local data could not be deleted: ${error.message}` : 'Local data could not be deleted.';
    }
    clearDialog.close();
  }
</script>

<svelte:head>
  <title>Webstrology | {route === 'profile' ? 'Profiles' : route[0].toUpperCase() + route.slice(1)}</title>
</svelte:head>

<a class="skip-link" href="#main">Skip to main content</a>
<header class="app-header">
  <button class="brand" type="button" on:click={() => navigate('profile')} aria-label="Open Webstrology profiles">
    <span class="brand-mark" aria-hidden="true">W</span>
    <span>Webstrology</span>
  </button>
  <nav class="primary-nav" aria-label="Primary navigation">
    <a href="#/profile" class:active={route === 'profile'} aria-current={route === 'profile' ? 'page' : undefined}>Profile</a>
    <a href="#/chart" class:active={route === 'chart'} aria-current={route === 'chart' ? 'page' : undefined}>Chart</a>
    <a href="#/horoscope" class:active={route === 'horoscope'} aria-current={route === 'horoscope' ? 'page' : undefined}>Horoscope</a>
    <a href="#/settings" class:active={route === 'settings'} aria-current={route === 'settings' ? 'page' : undefined}>Settings</a>
  </nav>
</header>

<main id="main" class="app-main">
  {#if storageError}
    <div class="notice notice-error" role="alert">
      <strong>Storage or network notice</strong>
      <span>{storageError}</span>
    </div>
  {/if}
  {#if statusMessage}
    <div class="notice" role="status" aria-live="polite">{statusMessage}</div>
  {/if}

  {#if route === 'profile'}
    <section>
      <div class="section-heading">
        <div>
          <p class="kicker">Profiles</p>
          <h1>Birth profiles</h1>
        </div>
        <button class="primary-button" type="button" on:click={openCreate}>New profile</button>
      </div>

      {#if data.profiles.length === 0}
        <div class="empty-state">
          <p class="kicker">No profiles yet</p>
          <h2>Create the first chart</h2>
          <p>Add a name, birth date, optional time, and place. Exact birth time is needed for Ascendant and houses.</p>
          <button class="primary-button" type="button" on:click={openCreate}>Create a profile</button>
        </div>
      {:else}
        <div class="profile-list">
          {#each data.profiles as profile}
            <article class="profile-row" class:active-profile={profile.id === data.activeProfileId}>
              <div>
                <p class="profile-name">{profile.name}</p>
                <p>{profile.birthDate}{profile.birthTime ? ` at ${profile.birthTime}` : ' · Birth time not provided'}</p>
                <p>{profile.place.name}, {profile.place.country ?? profile.place.timezone}</p>
              </div>
              <div class="row-actions">
                {#if profile.id === data.activeProfileId}
                  <span class="state-label">Active</span>
                {:else}
                  <button type="button" on:click={() => activateProfile(profile)}>Activate</button>
                {/if}
                <button type="button" on:click={() => openEdit(profile)}>Edit</button>
                <button class="danger-text" type="button" on:click={() => requestDelete(profile)}>Delete</button>
              </div>
            </article>
          {/each}
        </div>
      {/if}
    </section>
  {:else if route === 'chart'}
    {#if !activeProfile || !natalChart}
      <section class="empty-state">
        <p class="kicker">Chart</p>
        <h1>Add a profile to calculate a chart</h1>
        <p>No natal data is stored yet.</p>
        <button class="primary-button" type="button" on:click={() => navigate('profile')}>Create a profile</button>
      </section>
    {:else}
      <section>
        <div class="section-heading">
          <div>
            <p class="kicker">Natal chart</p>
            <h1>{activeProfile.name}</h1>
          </div>
          {#if activeProfile.birthTime}
            <span class="state-label">Time known</span>
          {:else}
            <span class="state-label muted">Birth time omitted</span>
          {/if}
        </div>
        <div class="chart-layout">
          <div class="wheel-panel">
            <ChartWheel placements={natalChart.placements} ascendant={natalChart.angles.ascendant} midheaven={natalChart.angles.midheaven} />
          </div>
          <div class="chart-readout">
            <h2>Chart summary</h2>
            {#each natalChart.placements.filter((item) => ['Sun', 'Moon'].includes(item.name)) as placement}
              <div class="summary-line">
                <span>{placement.name}</span>
                <strong>{placement.sign} {placement.degree.toFixed(2)}°</strong>
              </div>
            {/each}
            {#if natalChart.angles.ascendant !== null}
              <div class="summary-line"><span>Ascendant</span><strong>{formatLongitude(natalChart.angles.ascendant)}</strong></div>
              <div class="summary-line"><span>Midheaven</span><strong>{formatLongitude(natalChart.angles.midheaven!)}</strong></div>
            {:else}
              <p class="limitation">Ascendant and houses are omitted because no birth time was provided.</p>
            {/if}
          </div>
        </div>

        <div class="chart-data-grid">
          <section>
            <h2>Placements</h2>
            <div class="data-table-wrap">
              <table>
                <caption class="sr-only">Calculated natal placements</caption>
                <thead><tr><th scope="col">Point</th><th scope="col">Sign and degree</th><th scope="col">House</th><th scope="col">Motion</th></tr></thead>
                <tbody>
                  {#each natalChart.placements as placement}
                    <tr>
                      <th scope="row">{placement.name}</th>
                      <td>{formatLongitude(placement.longitude)}</td>
                      <td>{placement.house ?? 'Not calculated'}</td>
                      <td>{placement.retrograde ? 'Retrograde' : 'Direct'}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </section>
          <section>
            <h2>Major aspects</h2>
            {#if natalChart.aspects.length}
              <ul class="aspect-list">
                {#each natalChart.aspects as aspect}
                  <li><strong>{aspect.planetA} {aspect.type.toLowerCase()} {aspect.planetB}</strong><span>{aspect.orb.toFixed(2)}° orb</span></li>
                {/each}
              </ul>
            {:else}
              <p>No listed aspect falls within the documented orbs.</p>
            {/if}
          </section>
        </div>
        <section class="conventions">
          <h2>Calculation conventions</h2>
          <ul>{#each natalChart.conventions as convention}<li>{convention}</li>{/each}</ul>
          <p>Chart data is educational reflection, not scientific, medical, financial, or professional advice.</p>
        </section>
      </section>
    {/if}
  {:else if route === 'horoscope'}
    {#if !activeProfile}
      <section class="empty-state">
        <p class="kicker">Horoscope</p>
        <h1>Create a profile before generating readings</h1>
        <p>The readings need an active birth profile.</p>
        <button class="primary-button" type="button" on:click={() => navigate('profile')}>Create a profile</button>
      </section>
    {:else}
      <section>
        <div class="section-heading">
          <div>
            <p class="kicker">For {activeProfile.name}</p>
            <h1>Transit periods</h1>
          </div>
          <button type="button" on:click={refreshHoroscope}>Refresh reading</button>
        </div>
        <div class="period-tabs" role="tablist" aria-label="Horoscope periods">
          {#each ['daily', 'weekly', 'monthly', 'yearly'] as period}
            {#if data.preferences.visiblePeriods[period as HoroscopePeriod]}
              <button
                type="button"
                role="tab"
                aria-selected={horoscopePeriod === period}
                class:active={horoscopePeriod === period}
                on:click={() => setHoroscopePeriod(period as HoroscopePeriod)}
              >
                {period[0].toUpperCase() + period.slice(1)}
              </button>
            {/if}
          {/each}
        </div>
        {#if horoscopeReading}
          <article class="reading">
            <p class="kicker">Locally generated rule-based reading</p>
            <h2>{horoscopeReading.heading}</h2>
            <p class="period-context">{horoscopeReading.context}</p>
            <p class="reading-text">{horoscopeReading.text}</p>
            <h3>Active astrological triggers</h3>
            {#if horoscopeReading.triggers.length}
              <ul class="trigger-list">{#each horoscopeReading.triggers as trigger}<li>{trigger}</li>{/each}</ul>
            {:else}
              <p>No exact trigger is prominent for this period.</p>
            {/if}
            <p class="cache-status" role="status">{horoscopeStatus}</p>
          </article>
        {/if}
      </section>
    {/if}
  {:else}
    <section>
      <div class="section-heading">
        <div>
          <p class="kicker">Settings</p>
          <h1>Display and data</h1>
        </div>
      </div>
      <div class="settings-grid">
        <section>
          <h2>Appearance</h2>
          <fieldset>
            <legend>Theme</legend>
            <label><input type="radio" name="theme" checked={data.preferences.theme === 'system'} on:change={() => setTheme('system')} /> System</label>
            <label><input type="radio" name="theme" checked={data.preferences.theme === 'light'} on:change={() => setTheme('light')} /> Light</label>
            <label><input type="radio" name="theme" checked={data.preferences.theme === 'dark'} on:change={() => setTheme('dark')} /> Dark</label>
          </fieldset>
          <label class="field-label" for="time-format">Time format</label>
          <select id="time-format" value={data.preferences.timeFormat} on:change={(event) => { data.preferences.timeFormat = (event.currentTarget as HTMLSelectElement).value as '12h' | '24h'; persist('Time format saved.'); }}>
            <option value="24h">24-hour</option>
            <option value="12h">12-hour</option>
          </select>
        </section>
        <section>
          <h2>Horoscope periods</h2>
          {#each ['daily', 'weekly', 'monthly', 'yearly'] as period}
            <label class="check-row">
              <input type="checkbox" checked={data.preferences.visiblePeriods[period as HoroscopePeriod]} on:change={(event) => { data.preferences.visiblePeriods[period as HoroscopePeriod] = (event.currentTarget as HTMLInputElement).checked; persist('Horoscope visibility saved.'); }} />
              {period[0].toUpperCase() + period.slice(1)}
            </label>
          {/each}
        </section>
        <section>
          <h2>Browser data</h2>
          <p>Profiles, chart data, preferences, and readings remain in this browser. Browser storage is not encrypted, synced, or guaranteed to persist.</p>
          <div class="settings-actions">
            <button type="button" on:click={exportData}>Export JSON</button>
            <label class="file-button">Import JSON<input type="file" accept="application/json,.json" on:change={importData} /></label>
            <button class="danger-button" type="button" on:click={() => clearDialog.showModal()}>Delete all data</button>
          </div>
        </section>
        <section>
          <h2>Privacy and sources</h2>
          <p>Place search sends only the place query to the Open-Meteo Geocoding API. No names, birth details, chart positions, or readings are sent to a remote service.</p>
          <p>Astrology is for reflection and entertainment, not professional advice. There is no account, analytics service, or local AI connection in this release.</p>
          <p>A future optional local LLM would require separate origin, CORS, and consent design.</p>
        </section>
      </div>
    </section>
  {/if}
</main>

<dialog bind:this={profileDialog} aria-labelledby="profile-dialog-title">
  <form on:submit={saveProfile}>
    <div class="dialog-heading">
      <h2 id="profile-dialog-title">{editingProfile ? 'Edit profile' : 'New profile'}</h2>
      <button type="button" aria-label="Close profile dialog" on:click={closeProfileDialog}>Close</button>
    </div>
    {#if formError}<p class="form-error" role="alert">{formError}</p>{/if}
    <label for="profile-name">Name</label>
    <input id="profile-name" bind:value={formName} autocomplete="name" />
    <div class="form-row">
      <div><label for="birth-date">Birth date</label><input id="birth-date" type="date" bind:value={formBirthDate} /></div>
      <div><label for="birth-time">Birth time (optional)</label><input id="birth-time" type="time" bind:value={formBirthTime} /></div>
    </div>
    <label for="place-query">Birth place</label>
    <input id="place-query" bind:value={formPlaceQuery} on:input={schedulePlaceSearch} autocomplete="off" aria-describedby="place-help" />
    <p id="place-help" class="field-help">Place search sends the query to Open-Meteo. Select a result to store coordinates and timezone.</p>
    <label class="check-row">
      <input type="checkbox" bind:checked={manualPlace} />
      Enter exact coordinates manually
    </label>
    {#if manualPlace}
      <div class="manual-place">
        <label for="manual-place-name">Place name</label>
        <input id="manual-place-name" bind:value={manualPlaceName} />
        <div class="form-row">
          <div><label for="manual-latitude">Latitude</label><input id="manual-latitude" type="number" min="-90" max="90" step="0.0001" bind:value={manualLatitude} /></div>
          <div><label for="manual-longitude">Longitude</label><input id="manual-longitude" type="number" min="-180" max="180" step="0.0001" bind:value={manualLongitude} /></div>
        </div>
        <label for="manual-timezone">IANA timezone</label>
        <input id="manual-timezone" bind:value={manualTimezone} placeholder="America/Chicago" />
      </div>
    {:else}
    {#if placeLoading}<p role="status">Searching places.</p>{/if}
    {#if placeError}<p class="form-error" role="alert">{placeError}</p>{/if}
    {#if placeResults.length}
      <ul class="place-results" aria-label="Place search results">
        {#each placeResults as place}
          <li><button type="button" on:click={() => selectPlace(place)}>{place.name}{place.admin1 ? `, ${place.admin1}` : ''}{place.country ? `, ${place.country}` : ''}<span>{place.latitude.toFixed(4)}, {place.longitude.toFixed(4)}</span></button></li>
        {/each}
      </ul>
    {/if}
    {#if selectedPlace}<p class="selected-place"><strong>Selected:</strong> {selectedPlace.name}, {selectedPlace.timezone}</p>{/if}
    {/if}
    <div class="dialog-actions">
      <button type="button" on:click={closeProfileDialog}>Cancel</button>
      <button class="primary-button" type="submit">{editingProfile ? 'Save changes' : 'Create profile'}</button>
    </div>
  </form>
</dialog>

<dialog bind:this={deleteDialog} aria-labelledby="delete-title">
  <h2 id="delete-title">Delete {deletingProfile?.name ?? 'this profile'}?</h2>
  <p>This removes the profile and its cached horoscope readings from this browser.</p>
  <div class="dialog-actions">
    <button type="button" on:click={() => deleteDialog.close()}>Cancel</button>
    <button class="danger-button" type="button" on:click={confirmDelete}>Delete profile</button>
  </div>
</dialog>

<dialog bind:this={clearDialog} aria-labelledby="clear-title">
  <h2 id="clear-title">Delete all local data?</h2>
  <p>This removes every profile, preference, and cached reading from this browser.</p>
  <div class="dialog-actions">
    <button type="button" on:click={() => clearDialog.close()}>Cancel</button>
    <button class="danger-button" type="button" on:click={confirmClear}>Delete all data</button>
  </div>
</dialog>
