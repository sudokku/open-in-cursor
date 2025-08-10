// https://getflywheel.github.io/local-addon-api/modules/_local_main_.html
import * as Local from '@getflywheel/local';
import * as LocalMain from '@getflywheel/local/main';
import { spawn } from 'child_process';

export default function (context: LocalMain.AddonMainContext): void {
	// The context object allows us to intereact with various parts of Electron's main thread.
	const { electron } = context;
	const { ipcMain } = electron;

	const { localLogger, siteData } = LocalMain.getServiceContainer().cradle;

	// Local uses Winston for logging which means we can create create child
	// loggers with additional metadata. For example, the below child logger
	// will log something like this within the Local log:
	//
	// {"thread":"main","addon":"boilerplate","level":"info","message":"Saving count 47 for site 5efOKun5u.","timestamp":"2022-12-21T16:43:40.515Z"}
	const logger = localLogger.child({
		thread: 'main',
		addon: 'boilerplate',
	});

	LocalMain.addIpcAsyncListener('get-random-count', async () => Math.floor(Math.random() * 100));

	// Open the site's project directory in Cursor
	LocalMain.addIpcAsyncListener('open-in-cursor', async (siteId: string) => {
		try {
			const site = siteData.getSite(siteId) as Local.SiteJSON | undefined;
			if (!site) {
				logger.log('error', `Site not found for id: ${siteId}`);
				return false;
			}

			// Prefer the site root path; fall back to the app path if present
			const projectDir = (site as any).path || (site as any).paths?.app;
			if (!projectDir) {
				logger.log('error', `Project directory not found for site id: ${siteId}`);
				return false;
			}

			if (process.platform === 'darwin') {
				spawn('open', ['-a', 'Cursor', projectDir], { detached: true, stdio: 'ignore' }).unref();
			} else if (process.platform === 'win32') {
				// Assumes Cursor is installed and available on PATH; fallback is to open app if registered
				spawn('cmd', ['/c', 'start', '', 'Cursor', projectDir], { detached: true, stdio: 'ignore', shell: true }).unref();
			} else {
				// Linux or other platforms where 'cursor' CLI might be available
				spawn('cursor', [projectDir], { detached: true, stdio: 'ignore' }).unref();
			}

			logger.log('info', `Opening site ${siteId} in Cursor from ${projectDir}`);
			return true;
		} catch (error) {
			logger.log('error', `Failed to open site ${siteId} in Cursor: ${(error as Error).message}`);
			return false;
		}
	});

	ipcMain.on('save-count', async (event, siteId, count) => {
		LocalMain.sendIPCEvent('instructions');
		logger.log('info', `Saving count ${count} for site ${siteId}.`);
		siteData.updateSite(siteId, {
			id: siteId,
			boilerplateAddon: {
				count,
			},
		} as Partial<Local.SiteJSON>);
	});
}
