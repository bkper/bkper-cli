import { expect } from '../../helpers/test-setup.js';
import { Command } from 'commander';
import { registerAppCommands } from '../../../../src/commands/apps/register.js';

function findCommand(command: Command, name: string): Command {
    const found = command.commands.find(child => child.name() === name);
    if (!found) {
        throw new Error(`Command not found: ${name}`);
    }
    return found;
}

function optionLongNames(command: Command): string[] {
    return command.options.map(option => option.long).filter((name): name is string => Boolean(name));
}

describe('CLI - app command registration', function () {
    it('should not register removed split-worker flags', function () {
        const program = new Command();
        registerAppCommands(program);

        const app = findCommand(program, 'app');
        const get = findCommand(app, 'get');
        const deploy = findCommand(app, 'deploy');
        const undeploy = findCommand(app, 'undeploy');
        const status = findCommand(app, 'status');
        const dev = findCommand(app, 'dev');
        const logs = findCommand(app, 'logs');

        expect(get.registeredArguments.map(argument => argument.name())).to.deep.equal(['appId']);
        expect(status.registeredArguments.map(argument => argument.name())).to.deep.equal([
            'appId',
        ]);
        expect(status.registeredArguments[0]?.required).to.equal(false);
        expect(logs.registeredArguments.map(argument => argument.name())).to.deep.equal(['appId']);
        expect(optionLongNames(deploy)).to.not.include('--events');
        expect(optionLongNames(undeploy)).to.not.include('--events');
        expect(optionLongNames(dev)).to.not.include('--events');
        expect(optionLongNames(dev)).to.not.include('--web');
        expect(optionLongNames(dev)).to.not.include('--events-port');
        expect(optionLongNames(dev)).to.include('--client-port');

        // Log flags remain as request-category filters, not deployment selectors.
        expect(optionLongNames(logs)).to.include('--web');
        expect(optionLongNames(logs)).to.include('--events');
        expect(optionLongNames(logs)).to.include('--level');
        expect(optionLongNames(logs)).to.not.include('--outcome');
    });

    it('should list apps installed in a book with the shared book option', function () {
        const program = new Command();
        registerAppCommands(program);

        const list = findCommand(findCommand(program, 'app'), 'list');

        expect(list.options.find(option => option.long === '--book')?.short).to.equal('-b');
    });

    it("should register app api commands for reading specs and calling an app's API", function () {
        const program = new Command();
        registerAppCommands(program);

        const api = findCommand(findCommand(program, 'app'), 'api');
        const spec = findCommand(api, 'spec');
        const request = findCommand(api, 'request');

        expect(spec.registeredArguments.map(argument => argument.name())).to.deep.equal(['appId']);
        expect(optionLongNames(spec)).to.deep.equal(['--preview']);
        expect(request.registeredArguments.map(argument => argument.name())).to.deep.equal([
            'appId',
            'path',
        ]);
        expect(optionLongNames(request)).to.deep.equal(['--method', '--data', '--preview']);
    });

    it('should register app db commands that target preview unless --production is given', function () {
        const program = new Command();
        registerAppCommands(program);

        const db = findCommand(findCommand(program, 'app'), 'db');
        const execute = findCommand(db, 'execute');
        const exportCommand = findCommand(db, 'export');
        const restore = findCommand(db, 'restore');

        expect(db.commands.map(command => command.name())).to.deep.equal([
            'execute',
            'export',
            'restore',
        ]);
        expect(execute.registeredArguments.map(argument => argument.name())).to.deep.equal(['sql']);
        expect(execute.registeredArguments[0]?.required).to.equal(false);
        expect(optionLongNames(execute)).to.deep.equal(['--production']);
        expect(optionLongNames(exportCommand)).to.deep.equal(['--production', '--output']);
        expect(optionLongNames(restore)).to.deep.equal([
            '--to',
            '--bookmark',
            '--production',
            '--force',
        ]);
    });
});
