import { useState } from 'react';
import { Box, Flex, Text, IconButton, Tooltip } from '@radix-ui/themes';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CubeIcon,
  ReloadIcon,
  SymbolIcon,
  Pencil1Icon,
} from '@radix-ui/react-icons';
import type { ThingId, TreeNodeType } from '../types';
import { useActiveWorkspace } from '../hooks';
import CodeActionModal from './CodeActionModal';

export interface EditPropertyRequest {
  thingId: number;
  property: string;
  initialCode: string;
}

interface TreeNodeProps {
  nodeValue: TreeNodeType;
  label: string | number;
  registry: Record<number, TreeNodeType>;
  loadingMap: Record<number, boolean>;
  errorMap: Record<number, string | null>;
  onExpandRequest: (id: number, force?: boolean) => Promise<void>;
  expandOninit: boolean;
  inList: boolean;
  /** ID of the parent Thing when this node is a direct property on a Thing */
  parentThingId?: number | null;
  /** Scope where this thing lives (e.g. "//stuff"); falls back to active workspace scope */
  scope?: string;
  /** Callback bubbled up to the root TreeNode to open a single CodeActionModal */
  onEditProperty?: (req: EditPropertyRequest) => void;
  /** Optional callback after a property edit succeeds (e.g. refresh parent thing) */
  onPropertyUpdated?: (thingId: number) => void;
}

const VALID_IDENTIFIER_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const TEN_YEARS_SECONDS = 10 * 365.25 * 24 * 60 * 60;

function isLikelyUnixTimestamp(value: number): boolean {
  if (!Number.isInteger(value)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  return value >= nowSec - TEN_YEARS_SECONDS && value <= nowSec + TEN_YEARS_SECONDS;
}

function isThingRef(item: unknown): boolean {
  return (
    item !== null &&
    typeof item === 'object' &&
    !Array.isArray(item) &&
    Object.keys(item).length === 1 &&
    Number.isInteger(Object.values(item)[0])
  );
}

function getCollectionHint(value: unknown[]): string {
  if (value.length === 0) {
    return ' (may be a set or dict)';
  }

  // A ThingsDB set can only contain things: [{ '#': 1 }, { '#': 2 }, ...]
  if (value.every(isThingRef)) {
    return ' (may be a set)';
  }

  // A ThingsDB dict serialized as entries has [key, val] pairs where key is not a nested array
  const couldBeDictEntries = value.every(
    (item) => Array.isArray(item) && item.length === 2 && !Array.isArray(item[0])
  );
  if (couldBeDictEntries) {
    return ' (may be a dict)';
  }

  return '';
}

function buildPropertySnippet(
  thingId: number,
  propName: string,
  value: TreeNodeType
): string {
  const isValidIdent = VALID_IDENTIFIER_RE.test(propName);
  const escapedProp = propName.replace(/'/g, "\\'");
  const fmtThing = thingId === 1 ? '' : `thing(${thingId})`;
  const targetExpr = isValidIdent
    ? `${fmtThing}.${propName}`
    : `${fmtThing}.get('${escapedProp}')`;

  const formatAssign = (rhs: string) =>
    isValidIdent
      ? `${fmtThing}.${propName} = ${rhs};`
      : `${fmtThing}.set('${escapedProp}', ${rhs});`;

  // 1. Thing reference: { '#': 456 }
  if (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    Number.isInteger(Object.values(value)[0])
  ) {
    const refId = Object.values(value as ThingId)[0];
    return [
      `// Current value: thing(${refId})`,
      formatAssign(`thing(${refId})`),
    ].join('\n');
  }

  // 2. Null -> nil
  if (value === null) {
    return [
      `// Current value: nil`,
      formatAssign('nil'),
    ].join('\n');
  }

  // 3. Boolean
  if (typeof value === 'boolean') {
    return [
      `// Current value: ${value}`,
      formatAssign(String(value)),
    ].join('\n');
  }

  // 4. Number (check if it looks like a UNIX timestamp / timeval within ±10 years)
  if (typeof value === 'number') {
    if (isLikelyUnixTimestamp(value)) {
      const formattedDate = new Date(value * 1000).toISOString();
      return [
        `// Current value: ${value} (~${formattedDate})`,
        `// Warning: This looks like a Unix timestamp — use timeval(${value}) if this property stores a timeval`,
        formatAssign(String(value)),
      ].join('\n');
    }
    return [
      `// Current value: ${value}`,
      formatAssign(String(value)),
    ].join('\n');
  }

  // 5. String (could be str, datetime, uuid, closure, template, etc.)
  if (typeof value === 'string') {
    const preview =
      value.length > 120 ? `${JSON.stringify(value.slice(0, 120))}...` : JSON.stringify(value);
    return [
      `// Current value: ${preview}`,
      `// Note: Strings may represent some other type like datetime, uuid or template`,
      `${targetExpr};`,
    ].join('\n');
  }

  // 6. Array (List, Set, Tuple)
  if (Array.isArray(value)) {
    const hint = getCollectionHint(value);
    return [
      `// Contains ${value.length} item${value.length === 1 ? '' : 's'} ${hint}`,
      hint ? `// Check actual type with: type(${targetExpr});` : null,
      `${targetExpr};`,
    ].filter(x => x !== null).join('\n');
  }

  // Fallback for inline objects
  return [
    `// Inspect current value:`,
    `${targetExpr};`,
  ].join('\n');
}

export default function TreeNode({
  nodeValue,
  label,
  registry,
  loadingMap,
  errorMap,
  onExpandRequest,
  expandOninit,
  inList,
  parentThingId = null,
  scope,
  onEditProperty,
  onPropertyUpdated,
}: TreeNodeProps) {
  const [isExpanded, setIsExpanded] = useState(expandOninit);
  const [isHovered, setIsHovered] = useState(false);
  const [rootEditRequest, setRootEditRequest] = useState<EditPropertyRequest | null>(null);

  const { workspace } = useActiveWorkspace();

  // Root node owns the modal state unless an ancestor passed onEditProperty down
  const handleEditTrigger = onEditProperty ?? setRootEditRequest;
  const isEditableProperty =
    parentThingId !== null && typeof label === 'string' && !inList;

  // { '#': 123 } or { 'id': 123 } etc.
  const isThingReference =
    nodeValue !== null &&
    typeof nodeValue === 'object' &&
    !Array.isArray(nodeValue) &&
    Object.keys(nodeValue).length === 1 &&
    Number.isInteger(Object.values(nodeValue)[0]);
  const targetThingId = isThingReference ? Object.values(nodeValue as ThingId)[0] : null;

  // State...
  const isNodeCached = targetThingId !== null && registry[targetThingId] !== undefined;
  const isNodeLoading = targetThingId !== null && loadingMap[targetThingId];
  const nodeError = targetThingId !== null ? errorMap[targetThingId] : null;

  // Either the evaluated cached object payload, or a javascript Array
  const expandedData = targetThingId !== null ? registry[targetThingId] : nodeValue;
  const isExpandableType = expandedData !== null && typeof expandedData === 'object';

  const handleToggle = async () => {
    if (!isExpanded) {
      // Lazy fetch data
      if (targetThingId !== null && !isNodeCached) {
        await onExpandRequest(targetThingId);
      }
    }
    setIsExpanded(!isExpanded);
  };

  const handleRefresh = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (targetThingId === null || isNodeLoading) return;

    await onExpandRequest(targetThingId, true);
    if (!isExpanded) {
      setIsExpanded(true);
    }
  };

  const handleOpenEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isEditableProperty || parentThingId === null) return;

    const propName = String(label);
    handleEditTrigger({
      thingId: parentThingId,
      property: propName,
      initialCode: buildPropertySnippet(parentThingId, propName, nodeValue),
    });
  };

  const renderEditButton = () => {
    if (!isEditableProperty) return null;

    return (
      <Tooltip content={`Edit ${String(label)}`}>
        <IconButton
          size="1"
          variant="ghost"
          color="iris"
          aria-label={`Edit ${String(label)}`}
          onClick={handleOpenEdit}
          style={{
            cursor: 'pointer',
            width: '16px',
            height: '16px',
            marginLeft: '4px',
            opacity: isHovered ? 1 : 0,
            pointerEvents: isHovered ? 'auto' : 'none',
            transition: 'opacity 120ms ease',
          }}
        >
          <Pencil1Icon width="10" height="10" />
        </IconButton>
      </Tooltip>
    );
  };

  // Primitive values (strings, numbers, booleans, ...)
  if (!isThingReference && !isExpandableType) {
    let renderedValue = String(nodeValue);
    let tokenColor = 'var(--gray-12)';

    if (typeof nodeValue === 'string') {
      renderedValue = `"${nodeValue}"`;
      tokenColor = 'var(--green-11)';
    } else if (typeof nodeValue === 'number') {
      tokenColor = 'var(--amber-11)';
    } else if (typeof nodeValue === 'boolean') {
      tokenColor = 'var(--pink-11)';
    } else if (nodeValue === null) {
      renderedValue = 'null';
      tokenColor = 'var(--gray-8)';
    }

    return (
      <>
        <Flex
          align="center"
          gap="1"
          py="1"
          style={{ whiteSpace: 'nowrap' }}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <Text size="1" color="gray" weight="medium">{label}:</Text>
          <Text size="1" style={{ color: tokenColor, fontWeight: 500 }}>{renderedValue}</Text>
          {renderEditButton()}
        </Flex>

        {!onEditProperty && rootEditRequest && (
          <CodeActionModal
            open={true}
            onClose={(open) => {
              if (!open) setRootEditRequest(null);
            }}
            title={`Edit #${rootEditRequest.thingId}.${rootEditRequest.property}`}
            description={`Modify property '${rootEditRequest.property}' on thing(${rootEditRequest.thingId}).`}
            scope={scope || '@t'}
            initialCode={rootEditRequest.initialCode}
            requireCommit={false}
            environment={workspace.type}
            onSuccess={() => {
              void onExpandRequest(rootEditRequest.thingId, true);
              onPropertyUpdated?.(rootEditRequest.thingId);
            }}
          />
        )}
      </>
    );
  }

  const getSummaryLabel = () => {
    if (targetThingId !== null && !isNodeCached) {
      return `#${targetThingId} {…}`;
    }
    if (Array.isArray(expandedData)) {
      // List may actually be a Set, but this is unknown unless we query
      return `${inList ? 'Tuple' : 'List'} (${expandedData.length})`;
    }
    if (expandedData !== null && typeof expandedData === 'object') {
      return `#${targetThingId ?? 0} (${Object.keys(expandedData).length} keys)`;
    }
    return 'Object?'; // Should not happen
  };

  return (
    <Box>
      {/* HEADER */}
      <Flex
        align="center"
        gap="1"
        py="1"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <IconButton
          size="1"
          variant="ghost"
          color="gray"
          onClick={handleToggle}
          disabled={isNodeLoading}
          style={{ cursor: 'pointer', width: '16px', height: '16px' }}
        >
          {isNodeLoading ? (
            <SymbolIcon className="animate-spin" width="10" height="10" />
          ) : isExpanded ? (
            <ChevronDownIcon width="12" height="12" />
          ) : (
            <ChevronRightIcon width="12" height="12" />
          )}
        </IconButton>

        <Text size="1" color="gray" weight="medium">{label}:</Text>

        <Flex
          align="center"
          gap="1"
          className="cursor-pointer"
          onClick={() => { void handleToggle(); }}
        >
          {isThingReference && <CubeIcon width="12" height="12" color="var(--iris-8)" />}
          <Text
            size="1"
            weight="bold"
            style={{
              color: isThingReference ? 'var(--iris-11)' : 'var(--gray-10)',
              userSelect: 'none'
            }}
          >
            {getSummaryLabel()}
          </Text>
        </Flex>

        {isThingReference && isNodeCached && (
          <IconButton
            size="1"
            variant="ghost"
            color="gray"
            title="Refresh thing"
            aria-label="Refresh thing"
            onClick={(e) => { void handleRefresh(e); }}
            disabled={isNodeLoading}
            style={{ cursor: 'pointer', width: '16px', height: '16px', marginLeft: '2px' }}
          >
            <ReloadIcon
              className={isNodeLoading ? 'animate-spin' : undefined}
              width="10"
              height="10"
            />
          </IconButton>
        )}

        {renderEditButton()}

        {nodeError && (
          <Text size="1" color="red" style={{ fontStyle: 'italic', marginLeft: '8px' }}>
            ({nodeError})
          </Text>
        )}
      </Flex>

      {/* CHILDREN */}
      {isExpanded && expandedData && !isNodeLoading && !nodeError && (
        <Box
          style={{
            paddingLeft: '16px',
            borderLeft: '1px dashed var(--gray-4)',
            marginLeft: '7px',
            marginTop: '2px',
            marginBottom: '4px'
          }}
        >
          {Array.isArray(expandedData) ? (
            expandedData.length === 0 ? (
              <Text size="1" color="gray" style={{ fontStyle: 'italic', paddingLeft: '4px' }}>empty list</Text>
            ) : (
              expandedData.map((item, idx) => (
                <TreeNode
                  key={idx}
                  label={idx}
                  nodeValue={item}
                  registry={registry}
                  loadingMap={loadingMap}
                  errorMap={errorMap}
                  onExpandRequest={onExpandRequest}
                  expandOninit={false}
                  inList={true}
                  parentThingId={null}
                  scope={scope}
                  onEditProperty={handleEditTrigger}
                  onPropertyUpdated={onPropertyUpdated}
                />
              ))
            )
          ) : (
            Object.keys(expandedData).length === 0 ? (
              <Text size="1" color="gray" style={{ fontStyle: 'italic', paddingLeft: '4px' }}>empty object</Text>
            ) : (
              Object.entries(expandedData).map(([subKey, subVal]: [string, TreeNodeType]) => (
                <TreeNode
                  key={subKey}
                  label={subKey}
                  nodeValue={subVal}
                  registry={registry}
                  loadingMap={loadingMap}
                  errorMap={errorMap}
                  onExpandRequest={onExpandRequest}
                  expandOninit={false}
                  inList={false}
                  parentThingId={targetThingId}
                  scope={scope}
                  onEditProperty={handleEditTrigger}
                  onPropertyUpdated={onPropertyUpdated}
                />
              ))
            )
          )}
        </Box>
      )}

      {/* ROOT-LEVEL CODE ACTION MODAL */}
      {!onEditProperty && rootEditRequest && (
        <CodeActionModal
          open={true}
          onClose={(open) => {
            if (!open) setRootEditRequest(null);
          }}
          title={`Edit #${rootEditRequest.thingId}.${rootEditRequest.property}`}
          description={`Modify property '${rootEditRequest.property}' on thing(${rootEditRequest.thingId}).`}
          scope={scope || '@t'}
          initialCode={rootEditRequest.initialCode}
          requireCommit={false}
          environment={workspace.type}
          onSuccess={() => {
            void onExpandRequest(rootEditRequest.thingId, true);
            onPropertyUpdated?.(rootEditRequest.thingId);
          }}
        />
      )}
    </Box>
  );
}